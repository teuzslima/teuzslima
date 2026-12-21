import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Database, Download, HardDrive, Share, ShieldCheck, Smartphone, Trash2, Upload, Wand2 } from 'lucide-react';
import { useData } from '../actions';
import { AlertBox, Button, Card, Field, Input, Page, SectionTitle, Select, cx, useFeedback } from '../../components/ui';
import { repo, ValidationError } from '../../db/repository';
import { requestPersistentStorage } from '../../db/db';
import type { MaintenanceCategory, PaymentMethod, Settings } from '../../domain/types';
import { MAINTENANCE_LABEL, WEEKDAY_SHORT } from '../../domain/defaults';
import { centsToInput, formatBRL, formatPerKm, numberToInput, parseBRLToCents, parseDecimal } from '../../domain/money';
import { daysBetweenInclusive, weekdayOf, eachDay } from '../../domain/dates';
import { theoreticalCostPerKmCents } from '../../domain/finance';
import { backupFilename, downloadFile } from '../../lib/export';
import { DestinationTableEditor } from './DestinationTableEditor';

interface FormValues {
  urbanDay: string;
  btnDay: string;
  urbanNight: string;
  btnNight: string;
  nightEnd: string;
  defaultPayment: PaymentMethod;
  kmpl: string;
  fuelPrice: string;
  tankCapacity: string;
  initialTank: string;
  reservePerKm: string;
  intervals: Record<MaintenanceCategory, string>;
  operationStart: string;
  operationEnd: string;
  goalTotal: string;
  goalDaily: string;
  goalWeekly: string;
  goalMonthly: string;
  backupReminderDays: string;
}

function toForm(s: Settings): FormValues {
  const intervals = {} as Record<MaintenanceCategory, string>;
  (Object.keys(MAINTENANCE_LABEL) as MaintenanceCategory[]).forEach((c) => {
    intervals[c] = String(s.maintenanceIntervals.find((i) => i.category === c)?.everyKm ?? 0);
  });
  return {
    urbanDay: centsToInput(s.urbanDayCents),
    btnDay: centsToInput(s.btnDayCents),
    urbanNight: centsToInput(s.urbanNightCents),
    btnNight: centsToInput(s.btnNightCents),
    nightEnd: String(s.nightTariffEndHour),
    defaultPayment: s.defaultPayment,
    kmpl: numberToInput(s.referenceKmPerLiter, 2),
    fuelPrice: (s.referenceFuelPriceCents / 100).toFixed(2).replace('.', ','),
    tankCapacity: numberToInput(s.tankCapacityLiters, 2),
    initialTank: numberToInput(s.initialTankLiters, 2),
    reservePerKm: (s.maintenanceReservePerKmCents / 100).toFixed(2).replace('.', ','),
    intervals,
    operationStart: s.operationStart,
    operationEnd: s.operationEnd,
    goalTotal: centsToInput(s.goalTotalCents),
    goalDaily: centsToInput(s.goalDailyCents),
    goalWeekly: centsToInput(s.goalWeeklyCents),
    goalMonthly: centsToInput(s.goalMonthlyCents),
    backupReminderDays: String(s.backupReminderDays),
  };
}

const money = (v: string) => parseBRLToCents(v) >= 0 || 'Valor inválido';
const pos = (v: string) => parseDecimal(v) > 0 || 'Deve ser maior que zero';
const nonneg = (v: string) => parseDecimal(v) >= 0 || 'Valor inválido';

export function SettingsPage() {
  const d = useData();
  const { toast, confirm } = useFeedback();
  const [weekdays, setWeekdays] = useState<number[]>(d.settings.plannedWeekdays);
  const { register, handleSubmit, reset, formState, watch, setValue, getValues } = useForm<FormValues>({ defaultValues: toForm(d.settings) });
  const fileRef = useRef<HTMLInputElement>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [usage, setUsage] = useState<string | null>(null);

  // Recarrega o formulário quando as configurações mudam (ex.: após restaurar backup)
  useEffect(() => {
    reset(toForm(d.settings));
    setWeekdays(d.settings.plannedWeekdays);
  }, [d.settings, reset]);

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null));
    navigator.storage?.estimate?.().then((e) => e.usage != null && setUsage(`${(e.usage / 1024).toFixed(0)} KB`)).catch(() => undefined);
  }, []);

  const save = handleSubmit(async (v) => {
    try {
      await repo.saveSettings({
        urbanDayCents: parseBRLToCents(v.urbanDay),
        btnDayCents: parseBRLToCents(v.btnDay),
        urbanNightCents: parseBRLToCents(v.urbanNight),
        btnNightCents: parseBRLToCents(v.btnNight),
        nightTariffEndHour: Number(v.nightEnd),
        defaultPayment: v.defaultPayment,
        referenceKmPerLiter: parseDecimal(v.kmpl),
        referenceFuelPriceCents: Math.round(parseDecimal(v.fuelPrice) * 1000) / 10,
        tankCapacityLiters: parseDecimal(v.tankCapacity),
        initialTankLiters: parseDecimal(v.initialTank),
        maintenanceReservePerKmCents: Math.round(parseDecimal(v.reservePerKm) * 10000) / 100,
        maintenanceIntervals: (Object.keys(v.intervals) as MaintenanceCategory[]).map((c) => ({ category: c, everyKm: parseDecimal(v.intervals[c]) || 0 })),
        operationStart: v.operationStart,
        operationEnd: v.operationEnd,
        goalTotalCents: parseBRLToCents(v.goalTotal),
        goalDailyCents: parseBRLToCents(v.goalDaily),
        goalWeeklyCents: parseBRLToCents(v.goalWeekly),
        goalMonthlyCents: parseBRLToCents(v.goalMonthly),
        plannedWeekdays: weekdays,
        backupReminderDays: Math.max(1, Math.round(parseDecimal(v.backupReminderDays) || 3)),
      });
      toast('Configurações salvas');
    } catch (e) {
      toast(e instanceof ValidationError ? e.message : 'Erro ao salvar configurações', 'error');
    }
  });

  const suggestGoals = () => {
    const v = getValues();
    const total = parseBRLToCents(v.goalTotal);
    if (!(total > 0) || !v.operationStart || !v.operationEnd || v.operationEnd < v.operationStart) return;
    const planned = eachDay(v.operationStart, v.operationEnd).filter((x) => weekdays.includes(weekdayOf(x))).length || daysBetweenInclusive(v.operationStart, v.operationEnd);
    const daily = total / planned;
    setValue('goalDaily', centsToInput(Math.round(daily)), { shouldDirty: true });
    setValue('goalWeekly', centsToInput(Math.round(daily * weekdays.length)), { shouldDirty: true });
    setValue('goalMonthly', centsToInput(Math.round((total / daysBetweenInclusive(v.operationStart, v.operationEnd)) * 30.4)), { shouldDirty: true });
    toast('Metas diária, semanal e mensal sugeridas. Toque em salvar para aplicar.', 'info');
  };

  const exportBackup = async () => {
    const b = await repo.exportBackup();
    await downloadFile(backupFilename(), JSON.stringify(b, null, 2), 'application/json');
    await repo.markBackupDone();
    toast('Backup exportado. Guarde o arquivo no iCloud Drive / Google Drive.');
  };

  const onRestore = async (file: File) => {
    let json: unknown;
    try {
      json = JSON.parse(await file.text());
    } catch {
      toast('Arquivo inválido: não é um JSON.', 'error');
      return;
    }
    const ok = await confirm({
      title: 'Restaurar backup?',
      text: 'TODOS os dados atuais deste aparelho serão substituídos pelo conteúdo do arquivo. Recomendo exportar um backup antes.',
      confirmLabel: 'Substituir dados',
      danger: true,
    });
    if (!ok) return;
    try {
      const c = await repo.restoreBackup(json);
      toast(`Backup restaurado: ${c.rides} corridas, ${c.shifts} turnos, ${c.fuel} abastecimentos, ${c.expenses} despesas.`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha ao restaurar', 'error');
    }
  };

  const kmpl = parseDecimal(watch('kmpl'));
  const price = parseDecimal(watch('fuelPrice')) * 100;
  const theoretical = kmpl > 0 && price > 0 ? theoreticalCostPerKmCents(price, kmpl) : null;
  const err = formState.errors;

  return (
    <Page title="Configurações" subtitle="Tarifas, custos, metas e backup">
      <form onSubmit={save} noValidate className="space-y-4">
        <SectionTitle>Tarifas sem destino</SectionTitle>
        <Card className="space-y-3">
          <p className="text-xs text-ink-3">Antes da meia-noite</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Urbana" error={err.urbanDay?.message}>
              <Input prefix="R$" inputMode="decimal" {...register('urbanDay', { validate: money })} />
            </Field>
            <Field label="BTN / longa" error={err.btnDay?.message}>
              <Input prefix="R$" inputMode="decimal" {...register('btnDay', { validate: money })} />
            </Field>
          </div>
          <p className="text-xs text-ink-3">A partir da meia-noite</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Urbana" error={err.urbanNight?.message}>
              <Input prefix="R$" inputMode="decimal" {...register('urbanNight', { validate: money })} />
            </Field>
            <Field label="BTN / longa" error={err.btnNight?.message}>
              <Input prefix="R$" inputMode="decimal" {...register('btnNight', { validate: money })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Madrugada vai até" hint="00:00 até esta hora">
              <Select {...register('nightEnd')}>
                {Array.from({ length: 12 }, (_, h) => h + 1).map((h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Pagamento padrão">
              <Select {...register('defaultPayment')}>
                <option value="dinheiro">Dinheiro</option>
                <option value="pix">Pix</option>
                <option value="outro">Outro</option>
              </Select>
            </Field>
          </div>
        </Card>

        <SectionTitle>Combustível</SectionTitle>
        <Card className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Consumo de referência" error={err.kmpl?.message}>
              <Input inputMode="decimal" suffix="km/l" {...register('kmpl', { validate: pos })} />
            </Field>
            <Field label="Preço de referência" error={err.fuelPrice?.message}>
              <Input prefix="R$" inputMode="decimal" {...register('fuelPrice', { validate: pos })} />
            </Field>
            <Field label="Capacidade do tanque" error={err.tankCapacity?.message}>
              <Input inputMode="decimal" suffix="L" {...register('tankCapacity', { validate: nonneg })} />
            </Field>
            <Field label="Litros no tanque no início" error={err.initialTank?.message}>
              <Input inputMode="decimal" suffix="L" {...register('initialTank', { validate: nonneg })} />
            </Field>
          </div>
          <p className="text-xs text-ink-3">
            Custo teórico: <span className="font-semibold text-ink">{formatPerKm(theoretical)}</span> por km. Quando houver 2 abastecimentos completos com hodômetro, o consumo real substitui a referência automaticamente.
          </p>
        </Card>

        <SectionTitle>Manutenção</SectionTitle>
        <Card className="space-y-3">
          <Field label="Reserva por km" error={err.reservePerKm?.message} hint={`Provisão descontada do lucro: ${formatBRL(parseDecimal(watch('reservePerKm')) * 100 * 100)} a cada 100 km`}>
            <Input prefix="R$" inputMode="decimal" {...register('reservePerKm', { validate: nonneg })} />
          </Field>
          <p className="text-xs text-ink-3">Intervalos para alerta (km). Use 0 para desativar.</p>
          <div className="grid grid-cols-2 gap-3">
            {(Object.keys(MAINTENANCE_LABEL) as MaintenanceCategory[]).map((c) => (
              <Field key={c} label={MAINTENANCE_LABEL[c]}>
                <Input inputMode="numeric" suffix="km" {...register(`intervals.${c}` as const, { validate: nonneg })} />
              </Field>
            ))}
          </div>
        </Card>

        <SectionTitle>Operação e metas</SectionTitle>
        <Card className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Início da temporada">
              <Input type="date" {...register('operationStart', { required: true })} />
            </Field>
            <Field label="Encerramento">
              <Input type="date" {...register('operationEnd', { required: true, validate: (v, all) => v >= all.operationStart || 'Antes do início' })} />
            </Field>
          </div>
          <Field label="Meta da temporada (lucro operacional)" error={err.goalTotal?.message}>
            <Input prefix="R$" inputMode="decimal" className="text-lg font-semibold" {...register('goalTotal', { validate: money })} />
          </Field>
          <Field group label="Dias planejados para trabalhar">
            <div className="grid grid-cols-7 gap-1">
              {WEEKDAY_SHORT.map((w, i) => (
                <button
                  type="button"
                  key={w}
                  onClick={() => setWeekdays((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i].sort()))}
                  className={cx('h-10 rounded-lg text-xs font-semibold transition', weekdays.includes(i) ? 'bg-brand text-on-brand' : 'bg-surface-2 text-ink-3')}
                >
                  {w}
                </button>
              ))}
            </div>
          </Field>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Diária">
              <Input inputMode="decimal" {...register('goalDaily', { validate: money })} />
            </Field>
            <Field label="Semanal">
              <Input inputMode="decimal" {...register('goalWeekly', { validate: money })} />
            </Field>
            <Field label="Mensal">
              <Input inputMode="decimal" {...register('goalMonthly', { validate: money })} />
            </Field>
          </div>
          <Button type="button" variant="secondary" size="sm" icon={Wand2} onClick={suggestGoals}>
            Sugerir metas a partir da meta total
          </Button>
        </Card>

        <div className="sticky bottom-24 z-10">
          <Button type="submit" block size="lg" variant="income" disabled={formState.isSubmitting} className="shadow-xl shadow-black/50">
            Salvar configurações
          </Button>
        </div>
      </form>

      <SectionTitle>Tabela de preços por bairro</SectionTitle>
      <DestinationTableEditor settings={d.settings} />

      <SectionTitle>Backup e dados</SectionTitle>
      <Card className="space-y-3">
        <div className="flex items-start gap-3">
          <ShieldCheck size={20} className="mt-0.5 shrink-0 text-income" />
          <p className="text-sm text-ink-2">
            Seus dados ficam apenas neste aparelho (IndexedDB) e nunca são enviados a servidores. Faça backups regulares — se o app for removido ou os dados do Safari forem apagados, o histórico se perde.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs text-ink-3">
          <span className="flex items-center gap-1.5"><HardDrive size={13} /> Armazenamento persistente: {persisted == null ? '—' : persisted ? 'sim' : 'não'}</span>
          <span className="flex items-center gap-1.5"><Database size={13} /> Uso: {usage ?? '—'}</span>
        </div>
        <p className="text-xs text-ink-3">
          Último backup: {d.settings.lastBackupAt ? new Date(d.settings.lastBackupAt).toLocaleString('pt-BR') : 'nunca'}
        </p>
        <Button block icon={Download} onClick={exportBackup}>
          Exportar backup (JSON)
        </Button>
        <Button block variant="secondary" icon={Upload} onClick={() => fileRef.current?.click()}>
          Restaurar backup
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void onRestore(f);
          }}
        />
        <div className="grid grid-cols-2 items-end gap-2">
          <Field label="Lembrar backup a cada">
            <Input inputMode="numeric" suffix="dias" {...register('backupReminderDays')} />
          </Field>
          <Button variant="secondary" onClick={save}>
            Salvar
          </Button>
        </div>
        {persisted === false && (
          <Button
            block
            variant="ghost"
            size="sm"
            onClick={async () => {
              const r = await requestPersistentStorage();
              setPersisted(r);
              toast(r ? 'Armazenamento persistente ativado' : 'O navegador não concedeu persistência. Instale o app na tela inicial.', r ? 'success' : 'info');
            }}
          >
            Solicitar armazenamento persistente
          </Button>
        )}
      </Card>

      <SectionTitle>Instalar no iPhone</SectionTitle>
      <Card className="space-y-2 text-sm text-ink-2">
        <p className="flex items-center gap-2 font-semibold text-ink">
          <Smartphone size={17} /> Use como aplicativo
        </p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Abra este endereço no <b>Safari</b>.</li>
          <li>
            Toque em <Share size={13} className="inline" /> <b>Compartilhar</b>.
          </li>
          <li>Escolha <b>Adicionar à Tela de Início</b>.</li>
        </ol>
        <p className="text-xs text-ink-3">Depois de instalado, o Moto Control abre em tela cheia e funciona offline.</p>
      </Card>

      <SectionTitle>Zona de perigo</SectionTitle>
      <AlertBox
        level="erro"
        title="Apagar todos os registros"
        detail="Remove corridas, turnos, abastecimentos e despesas. As configurações são mantidas."
        action={
          <Button
            size="sm"
            variant="danger"
            icon={Trash2}
            onClick={async () => {
              if (!(await confirm({ title: 'Apagar TODOS os registros?', text: 'Esta ação não pode ser desfeita. Exporte um backup antes.', confirmLabel: 'Continuar', danger: true }))) return;
              if (!(await confirm({ title: 'Tem certeza absoluta?', text: 'Todo o histórico financeiro deste aparelho será apagado.', confirmLabel: 'Apagar tudo', danger: true }))) return;
              await repo.clearAllData();
              toast('Todos os registros foram apagados', 'info');
            }}
          >
            Apagar registros
          </Button>
        }
      />
      <p className="pb-4 text-center text-xs text-ink-3">Moto Control v1.0 · dados 100% locais</p>
    </Page>
  );
}
