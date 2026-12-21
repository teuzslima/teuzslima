import { Controller, useForm } from 'react-hook-form';
import type { Shift, ShiftType } from '../../domain/types';
import { formatDateBR, formatDuration, nowTime, todayISO } from '../../domain/dates';
import { numberToInput, parseDecimal, formatBRL, formatKm, formatLiters } from '../../domain/money';
import { SHIFT_TYPE_LABEL } from '../../domain/defaults';
import { suggestShiftType } from '../../domain/shifts';
import type { ShiftView } from '../../domain/finance';
import { AlertBox, Badge, Button, Field, Input, Row, Segmented, Select, Textarea } from '../../components/ui';

const SHIFT_OPTIONS = (Object.keys(SHIFT_TYPE_LABEL) as ShiftType[]).map((k) => ({ value: k, label: SHIFT_TYPE_LABEL[k] }));

function parseOdo(v: string): number | null {
  if (!v.trim()) return null;
  const n = parseDecimal(v);
  return Number.isFinite(n) ? n : null;
}
const odoRule = (v: string) => !v.trim() || (Number.isFinite(parseDecimal(v)) && parseDecimal(v) >= 0) || 'Hodômetro inválido';

/* ------------------------------ Iniciar ------------------------------ */

export function StartShiftForm({
  suggestedOdometer,
  onSubmit,
  onCancel,
}: {
  suggestedOdometer: number | null;
  onSubmit: (v: { type: ShiftType; startDate: string; startTime: string; odometerStart: number | null; notes?: string }) => Promise<void>;
  onCancel: () => void;
}) {
  const time = nowTime();
  const { register, handleSubmit, control, formState } = useForm({
    defaultValues: { type: suggestShiftType(time), startDate: todayISO(), startTime: time, odometer: '', notes: '' },
  });
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit((v) =>
        onSubmit({ type: v.type, startDate: v.startDate, startTime: v.startTime, odometerStart: parseOdo(v.odometer), notes: v.notes.trim() || undefined }),
      )}
    >
      <Controller
        control={control}
        name="type"
        render={({ field }) => (
          <Field group label="Tipo de turno">
            <div className="grid grid-cols-2 gap-2">
              {SHIFT_OPTIONS.map((o) => (
                <button
                  type="button"
                  key={o.value}
                  onClick={() => field.onChange(o.value)}
                  className={`h-12 rounded-xl border text-[15px] font-semibold transition ${field.value === o.value ? 'border-brand bg-brand text-on-brand' : 'border-line bg-surface-2 text-ink-2'}`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </Field>
        )}
      />
      <Field
        label="Hodômetro inicial"
        error={formState.errors.odometer?.message}
        hint={suggestedOdometer != null ? `Última leitura conhecida: ${numberToInput(suggestedOdometer)} km (confira no painel)` : 'Recomendado: é a base do custo de combustível do turno.'}
      >
        <Input inputMode="decimal" suffix="km" placeholder="Ex.: 12345" autoFocus {...register('odometer', { validate: odoRule })} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Data">
          <Input type="date" {...register('startDate', { required: true })} />
        </Field>
        <Field label="Início">
          <Input type="time" {...register('startTime', { required: true })} />
        </Field>
      </div>
      <Field label="Observações">
        <Textarea placeholder="Opcional" {...register('notes')} />
      </Field>
      <div className="grid grid-cols-[1fr_2fr] gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" variant="income" disabled={formState.isSubmitting}>
          Iniciar turno
        </Button>
      </div>
    </form>
  );
}

/* ------------------------------ Encerrar ------------------------------ */

export function CloseShiftForm({
  shift,
  onSubmit,
  onCancel,
}: {
  shift: Shift;
  onSubmit: (v: { endDate: string; endTime: string; odometerEnd: number | null; notes?: string }) => Promise<void>;
  onCancel: () => void;
}) {
  const { register, handleSubmit, formState, watch } = useForm({
    defaultValues: { endDate: todayISO(), endTime: nowTime(), odometer: '', notes: shift.notes ?? '' },
  });
  const odo = parseOdo(watch('odometer'));
  const km = odo != null && shift.odometerStart != null ? odo - shift.odometerStart : null;
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit((v) => onSubmit({ endDate: v.endDate, endTime: v.endTime, odometerEnd: parseOdo(v.odometer), notes: v.notes.trim() || undefined }))}
    >
      <div className="rounded-xl bg-surface-2 p-3 text-sm text-ink-2">
        {SHIFT_TYPE_LABEL[shift.type]} iniciado em {formatDateBR(shift.startDate)} às {shift.startTime}
        {shift.odometerStart != null && <> · hodômetro inicial {numberToInput(shift.odometerStart)} km</>}
      </div>
      <Field
        label="Hodômetro final"
        error={formState.errors.odometer?.message}
        hint={km != null ? (km < 0 ? undefined : `Distância do turno: ${formatKm(km)}`) : 'Sem hodômetro, a distância será a soma das corridas com km informado.'}
      >
        <Input inputMode="decimal" suffix="km" autoFocus {...register('odometer', { validate: odoRule })} />
      </Field>
      {km != null && km < 0 && <AlertBox level="erro" title="Hodômetro final inferior ao inicial" detail="Corrija a leitura antes de encerrar." />}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Data de término">
          <Input type="date" {...register('endDate', { required: true })} />
        </Field>
        <Field label="Término">
          <Input type="time" {...register('endTime', { required: true })} />
        </Field>
      </div>
      <Field label="Observações">
        <Textarea {...register('notes')} />
      </Field>
      <div className="grid grid-cols-[1fr_2fr] gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" variant="danger" disabled={formState.isSubmitting || (km != null && km < 0)}>
          Encerrar turno
        </Button>
      </div>
    </form>
  );
}

/* ------------------------------ Editar ------------------------------ */

export function EditShiftForm({
  shift,
  onSubmit,
  onCancel,
}: {
  shift: Shift;
  onSubmit: (v: Omit<Shift, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onCancel: () => void;
}) {
  const { register, handleSubmit, control, formState, watch } = useForm({
    defaultValues: {
      type: shift.type,
      startDate: shift.startDate,
      startTime: shift.startTime,
      endDate: shift.endDate ?? '',
      endTime: shift.endTime ?? '',
      odometerStart: shift.odometerStart != null ? numberToInput(shift.odometerStart) : '',
      odometerEnd: shift.odometerEnd != null ? numberToInput(shift.odometerEnd) : '',
      status: shift.status,
      notes: shift.notes ?? '',
    },
  });
  const status = watch('status');
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit((v) =>
        onSubmit({
          type: v.type,
          startDate: v.startDate,
          startTime: v.startTime,
          endDate: v.status === 'encerrado' ? v.endDate || null : null,
          endTime: v.status === 'encerrado' ? v.endTime || null : null,
          odometerStart: parseOdo(v.odometerStart),
          odometerEnd: v.status === 'encerrado' ? parseOdo(v.odometerEnd) : null,
          status: v.status,
          notes: v.notes.trim() || undefined,
        }),
      )}
    >
      <Field label="Tipo">
        <Select {...register('type')}>
          {SHIFT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </Field>
      <Controller
        control={control}
        name="status"
        render={({ field }) => (
          <Field group label="Situação">
            <Segmented value={field.value} onChange={field.onChange} options={[{ value: 'ativo', label: 'Ativo' }, { value: 'encerrado', label: 'Encerrado' }]} />
          </Field>
        )}
      />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Data início">
          <Input type="date" {...register('startDate', { required: true })} />
        </Field>
        <Field label="Hora início">
          <Input type="time" {...register('startTime', { required: true })} />
        </Field>
        {status === 'encerrado' && (
          <>
            <Field label="Data término">
              <Input type="date" {...register('endDate', { required: 'Obrigatório' })} />
            </Field>
            <Field label="Hora término">
              <Input type="time" {...register('endTime', { required: 'Obrigatório' })} />
            </Field>
          </>
        )}
        <Field label="Hodômetro inicial" error={formState.errors.odometerStart?.message}>
          <Input inputMode="decimal" suffix="km" {...register('odometerStart', { validate: odoRule })} />
        </Field>
        {status === 'encerrado' && (
          <Field label="Hodômetro final" error={formState.errors.odometerEnd?.message}>
            <Input inputMode="decimal" suffix="km" {...register('odometerEnd', { validate: odoRule })} />
          </Field>
        )}
      </div>
      <Field label="Observações">
        <Textarea {...register('notes')} />
      </Field>
      <div className="grid grid-cols-[1fr_2fr] gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={formState.isSubmitting}>
          Salvar turno
        </Button>
      </div>
    </form>
  );
}

/* ------------------------------ Resumo ------------------------------ */

export function ShiftSummary({ view }: { view: ShiftView }) {
  const s = view.shift;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="info">{SHIFT_TYPE_LABEL[s.type]}</Badge>
        <Badge tone={s.status === 'ativo' ? 'income' : 'neutral'}>{s.status === 'ativo' ? 'Em andamento' : 'Encerrado'}</Badge>
        {view.kmSource === 'corridas' && <Badge tone="warn">km pela soma das corridas</Badge>}
        {view.kmSource === 'sem_dados' && <Badge tone="warn">sem quilometragem</Badge>}
      </div>
      <div className="rounded-2xl bg-surface-2 p-4">
        <p className="text-xs text-ink-3">Lucro operacional estimado</p>
        <p className={`text-3xl font-bold tabular ${view.profitCents >= 0 ? 'text-income' : 'text-expense'}`}>{formatBRL(view.profitCents)}</p>
        <p className="mt-1 text-sm text-ink-2">
          {view.profitPerHourCents != null ? `${formatBRL(view.profitPerHourCents)}/h` : '—'} · {formatDuration(view.durationMin)}
        </p>
      </div>
      <div>
        <Row label="Início" value={`${formatDateBR(s.startDate)} ${s.startTime}`} />
        <Row label="Término" value={s.endDate ? `${formatDateBR(s.endDate)} ${s.endTime}` : 'em andamento'} />
        <Row label="Duração" value={formatDuration(view.durationMin)} />
        <Row label="Corridas" value={view.rides.length} />
        <Row label="Faturamento bruto" value={formatBRL(view.grossCents)} tone="income" />
        <Row label="Quilometragem" value={formatKm(view.km)} />
        {view.passengerKm > 0 && <Row label="km com passageiro" value={formatKm(view.passengerKm)} />}
        {view.deadheadKm != null && <Row label="km sem passageiro" value={formatKm(view.deadheadKm)} />}
        <Row label={`Combustível consumido (${formatLiters(view.fuelLiters)})`} value={`− ${formatBRL(view.fuelCostCents)}`} tone="expense" />
        <Row label="Reserva de manutenção" value={`− ${formatBRL(view.reserveCents)}`} tone="expense" />
        <Row label="Lucro operacional" value={formatBRL(view.profitCents)} tone={view.profitCents >= 0 ? 'income' : 'expense'} strong />
        <Row label="Lucro por hora" value={view.profitPerHourCents != null ? formatBRL(view.profitPerHourCents) : '—'} />
      </div>
      {view.warnings.map((w) => (
        <AlertBox key={w} level="aviso" title="Inconsistência" detail={w} />
      ))}
    </div>
  );
}
