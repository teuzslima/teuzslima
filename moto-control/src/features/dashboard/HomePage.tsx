import { useMemo, type ReactNode } from 'react';
import {
  Bike,
  CalendarCheck,
  Clock,
  Fuel,
  Gauge,
  Moon,
  Play,
  Plus,
  Receipt,
  Square,
  Sun,
  Trophy,
  TrendingUp,
  Wallet,
  Wrench,
  Zap,
  Hash,
  ChevronRight,
} from 'lucide-react';
import { useActions, useData } from '../actions';
import { AlertBox, Badge, Button, Card, Page, ProgressBar, SectionTitle, Stat, cx } from '../../components/ui';
import { PeriodFilter, describeRange, rangeFor, usePeriod } from '../../components/PeriodFilter';
import { reserveBalance, summarize } from '../../domain/finance';
import { formatBRL, formatKm, formatLiters, formatPercent } from '../../domain/money';
import { formatDateBR, formatDuration, nowTime, todayISO } from '../../domain/dates';
import { suggestedFare, tariffPeriod } from '../../domain/tariffs';
import { SHIFT_TYPE_LABEL, WEEKDAY_LABEL } from '../../domain/defaults';
import { backupAlert, maintenanceStatus, odometerAlerts, type Alert } from '../../domain/alerts';
import { lastKnownOdometer } from '../../domain/shifts';
import { computeProjection } from '../../domain/projections';
import { navigate } from '../../lib/router';
import { RideItem } from '../rides/RideItem';
import { parseISO } from 'date-fns';

export function HomePage() {
  const d = useData();
  const a = useActions();
  const [period, setPeriod] = usePeriod('hoje');
  const today = todayISO(d.now);
  const range = rangeFor(period, today);
  const summary = useMemo(() => summarize(d.analysis, d.data, range), [d.analysis, d.data, range.start, range.end]); // eslint-disable-line react-hooks/exhaustive-deps
  const time = nowTime(d.now);
  const night = tariffPeriod(time, d.settings) === 'madrugada';
  const activeView = d.activeShift ? d.analysis.shifts.find((s) => s.shift.id === d.activeShift!.id) : null;
  const reserve = reserveBalance(d.analysis, d.expenses);
  const projection = useMemo(() => computeProjection(d.analysis, d.settings, today), [d.analysis, d.settings, today]);

  const alerts = useMemo(() => {
    const list: (Alert & { action?: ReactNode })[] = [];
    const b = backupAlert(d.settings, d.rides.length + d.fuel.length + d.shifts.length > 0, d.now);
    if (b) list.push({ ...b, action: <Button size="sm" variant="secondary" onClick={() => navigate('configuracoes')}>Fazer backup</Button> });
    for (const x of odometerAlerts(d.shifts, d.fuel, d.expenses)) list.push(x);
    const odo = lastKnownOdometer(d.shifts, d.fuel);
    for (const m of maintenanceStatus(d.settings, d.expenses, odo)) {
      if (m.state === 'vencido') list.push({ id: `m-${m.category}`, level: 'erro' as const, title: `${m.label}: manutenção vencida`, detail: `${formatKm(m.kmSince, 0)} desde a última (intervalo ${formatKm(m.everyKm, 0)}).` });
      if (m.state === 'proximo') list.push({ id: `m-${m.category}`, level: 'aviso' as const, title: `${m.label}: faltam ${formatKm(m.remainingKm, 0)}`, detail: `Intervalo configurado: ${formatKm(m.everyKm, 0)}.` });
    }
    if (d.analysis.tank.deficitLiters > 0.5)
      list.push({
        id: 'deficit',
        level: 'info' as const,
        title: 'Consumo maior que os abastecimentos registrados',
        detail: `${formatLiters(d.analysis.tank.deficitLiters)} consumidos sem abastecimento correspondente. Registre os abastecimentos ou informe o combustível inicial do tanque nas configurações.`,
      });
    return list;
  }, [d.settings, d.rides.length, d.fuel, d.shifts, d.expenses, d.analysis.tank.deficitLiters, d.now]);

  const weekday = WEEKDAY_LABEL[parseISO(today).getDay()];

  return (
    <Page
      title={<>Moto <span className="text-brand">Control</span></>}
      subtitle={`${weekday}, ${formatDateBR(today)} · Paulo Afonso`}
      action={
        <Badge tone={night ? 'warn' : 'neutral'}>
          {night ? <Moon size={12} /> : <Sun size={12} />}
          {night ? 'Tarifa madrugada' : 'Tarifa normal'}
        </Badge>
      }
    >
      {/* Turno ativo */}
      {d.activeShift && activeView ? (
        <Card className="border-income/30 bg-gradient-to-br from-income-soft to-surface" onClick={() => a.showShift(d.activeShift!.id)}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-income opacity-60" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-income" />
              </span>
              <span className="text-sm font-semibold text-income">Turno {SHIFT_TYPE_LABEL[d.activeShift.type].toLowerCase()} em andamento</span>
            </div>
            <span className="text-sm text-ink-2 tabular">
              <Clock size={13} className="mr-1 inline" />
              {formatDuration(activeView.durationMin)}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-3">
            <div>
              <p className="text-[11px] text-ink-3">Faturado</p>
              <p className="text-lg font-semibold tabular text-income">{formatBRL(activeView.grossCents)}</p>
            </div>
            <div>
              <p className="text-[11px] text-ink-3">Corridas</p>
              <p className="text-lg font-semibold tabular">{activeView.rides.length}</p>
            </div>
            <div>
              <p className="text-[11px] text-ink-3">Desde</p>
              <p className="text-lg font-semibold tabular">{d.activeShift.startTime}</p>
            </div>
          </div>
        </Card>
      ) : (
        <Card className="flex items-center justify-between gap-3">
          <div>
            <p className="font-semibold">Nenhum turno ativo</p>
            <p className="text-sm text-ink-3">Inicie um turno para vincular as corridas e o hodômetro.</p>
          </div>
        </Card>
      )}

      {/* Registro rápido */}
      <div>
        <SectionTitle>Registro rápido · 1 toque</SectionTitle>
        <div className="mt-2 grid grid-cols-2 gap-3">
          {(['urbana', 'btn'] as const).map((type) => (
            <button
              key={type}
              onClick={() => a.quickRide(type)}
              className="group relative overflow-hidden rounded-2xl border border-brand/40 bg-gradient-to-br from-brand-soft to-surface p-4 text-left transition active:scale-[0.97]"
            >
              <Zap size={18} className="text-brand" />
              <p className="mt-2 text-sm font-medium text-ink-2">{type === 'urbana' ? 'Urbana' : 'BTN / Longa'}</p>
              <p className="text-2xl font-bold tabular text-ink">{formatBRL(suggestedFare(type, time, d.settings))}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Destinos da tabela - 1 toque */}
      <div>
        <SectionTitle>Destinos frequentes · tabela{night && d.settings.doubleTableAtNight ? ' ×2' : ''}</SectionTitle>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {a.frequent.map((dest) => (
            <button
              key={dest.id}
              onClick={() => a.quickDestination(dest)}
              className="rounded-xl border border-line/70 bg-surface px-2.5 py-2.5 text-left transition active:scale-95 active:border-brand"
            >
              <p className="truncate text-[12px] font-medium text-ink-2">{dest.name}</p>
              <p className="text-[15px] font-bold tabular text-brand">{formatBRL(suggestedFare('urbana', time, d.settings, { destinationId: dest.id }))}</p>
            </button>
          ))}
        </div>
        <p className="mt-1.5 px-1 text-[11px] text-ink-3">Outro bairro ou Guarita PA4: toque em “Nova corrida” e busque na tabela.</p>
      </div>

      {/* Ações */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { label: 'Nova corrida', icon: Plus, onClick: () => a.openRide(), tone: 'text-income' },
          { label: 'Abastecer', icon: Fuel, onClick: () => a.openFuel(), tone: 'text-warn' },
          { label: 'Iniciar turno', icon: Play, onClick: a.startShift, tone: 'text-info', disabled: !!d.activeShift },
          { label: 'Finalizar turno', icon: Square, onClick: a.closeShift, tone: 'text-expense', disabled: !d.activeShift },
        ].map((x) => (
          <button
            key={x.label}
            onClick={x.onClick}
            disabled={x.disabled}
            className="flex flex-col items-center gap-1.5 rounded-2xl border border-line/70 bg-surface px-1 py-3 transition active:scale-95 disabled:opacity-35"
          >
            <span className={cx('grid h-10 w-10 place-items-center rounded-xl bg-surface-2', x.tone)}>
              <x.icon size={20} strokeWidth={2.2} />
            </span>
            <span className="text-center text-[11.5px] font-medium leading-tight text-ink-2">{x.label}</span>
          </button>
        ))}
      </div>

      {alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.slice(0, 4).map((al) => (
            <AlertBox key={al.id} level={al.level} title={al.title} detail={al.detail} action={al.action} />
          ))}
        </div>
      )}

      {/* Indicadores */}
      <SectionTitle>Indicadores</SectionTitle>
      <PeriodFilter value={period} onChange={setPeriod} />

      <Card className="relative overflow-hidden">
        <p className="text-xs font-medium text-ink-3">Lucro operacional estimado · {describeRange(range)}</p>
        <p className={cx('mt-1 text-4xl font-bold tracking-tight tabular', summary.operationalProfitCents >= 0 ? 'text-income' : 'text-expense')}>
          {formatBRL(summary.operationalProfitCents)}
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-3 text-[12px]">
          <div>
            <p className="text-ink-3">Bruto</p>
            <p className="font-semibold tabular text-income">{formatBRL(summary.grossCents)}</p>
          </div>
          <div>
            <p className="text-ink-3">Combustível</p>
            <p className="font-semibold tabular text-expense">− {formatBRL(summary.fuelCostCents)}</p>
          </div>
          <div>
            <p className="text-ink-3">Manutenção</p>
            <p className="font-semibold tabular text-expense">− {formatBRL(summary.reserveCents)}</p>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Stat label="Faturamento bruto" value={formatBRL(summary.grossCents)} tone="income" icon={Wallet} />
        <Stat label="Combustível" value={formatBRL(summary.fuelCostCents)} tone="expense" icon={Fuel} sub={`Abastecido: ${formatBRL(summary.fuelPurchasedCents)}`} />
        <Stat label="Manutenção" value={formatBRL(reserve.balanceCents)} tone={reserve.balanceCents >= 0 ? 'warn' : 'expense'} icon={Wrench} sub={`No período: ${formatBRL(summary.reserveCents)}`} />
        <Stat label="Corridas" value={summary.rideCount} icon={Hash} sub={`Média ${formatBRL(summary.avgPerRideCents)}`} />
        <Stat label="Quilometragem" value={formatKm(summary.km)} icon={Gauge} />
        <Stat label="Lucro por hora" value={summary.profitPerHourCents != null ? formatBRL(summary.profitPerHourCents) : '—'} icon={TrendingUp} tone="income" sub={summary.minutesWorked ? formatDuration(summary.minutesWorked) + ' em turno' : 'sem turnos'} />
        <Stat
          label="Melhor dia"
          value={summary.bestDay ? formatBRL(summary.bestDay.profitCents) : '—'}
          icon={Trophy}
          tone="warn"
          sub={summary.bestDay ? `${WEEKDAY_LABEL[parseISO(summary.bestDay.date).getDay()]} ${formatDateBR(summary.bestDay.date).slice(0, 5)}` : 'sem dados'}
        />
        <Stat
          label="Melhor turno"
          value={summary.bestShift ? formatBRL(summary.bestShift.profitCents) : '—'}
          icon={CalendarCheck}
          tone="warn"
          sub={summary.bestShift ? `${SHIFT_TYPE_LABEL[summary.bestShift.shift.type]} ${formatDateBR(summary.bestShift.opDate).slice(0, 5)}` : 'sem turnos encerrados'}
        />
      </div>

      {/* Meta */}
      <Card onClick={() => navigate('relatorios', { aba: 'metas' })}>
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold">Meta da temporada</p>
          <ChevronRight size={18} className="text-ink-3" />
        </div>
        <div className="mt-2 flex items-baseline justify-between">
          <p className="text-xl font-bold tabular text-income">{formatBRL(projection.achievedCents)}</p>
          <p className="text-sm text-ink-3 tabular">de {formatBRL(projection.goalCents)}</p>
        </div>
        <div className="mt-2">
          <ProgressBar ratio={projection.ratio} />
        </div>
        <p className="mt-2 text-xs text-ink-3">
          {formatPercent(projection.ratio)} · faltam {formatBRL(projection.missingCents)}
          {projection.neededPerDayCents != null && ` · ${formatBRL(projection.neededPerDayCents)}/dia até ${formatDateBR(d.settings.operationEnd)}`}
        </p>
      </Card>

      {/* Atalhos */}
      <div className="grid grid-cols-2 gap-3">
        <Card onClick={() => navigate('turnos')} className="flex items-center gap-3">
          <Bike size={20} className="text-info" />
          <div>
            <p className="text-sm font-semibold">Turnos</p>
            <p className="text-xs text-ink-3">{d.shifts.length} registrado(s)</p>
          </div>
        </Card>
        <Card onClick={() => navigate('manutencao')} className="flex items-center gap-3">
          <Receipt size={20} className="text-warn" />
          <div>
            <p className="text-sm font-semibold">Manutenção</p>
            <p className="text-xs text-ink-3">e despesas</p>
          </div>
        </Card>
      </div>

      <SectionTitle action={<button className="text-sm text-ink-2" onClick={() => navigate('corridas')}>Ver todas</button>}>Últimas corridas</SectionTitle>
      {d.analysis.rides.length === 0 ? (
        <p className="px-1 text-sm text-ink-3">Nenhuma corrida registrada ainda. Use o registro rápido acima.</p>
      ) : (
        <Card className="divide-y divide-line/60 p-0">
          {[...d.analysis.rides].reverse().slice(0, 5).map((r) => (
            <RideItem key={r.id} ride={r} />
          ))}
        </Card>
      )}
    </Page>
  );
}
