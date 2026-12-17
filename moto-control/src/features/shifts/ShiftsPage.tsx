import { useMemo } from 'react';
import { ArrowLeft, Bike, Play, Square } from 'lucide-react';
import { useActions, useData } from '../actions';
import { Badge, Button, Card, EmptyState, IconButton, Page, Stat } from '../../components/ui';
import { PeriodFilter, rangeFor, usePeriod } from '../../components/PeriodFilter';
import { inRange } from '../../domain/finance';
import { formatBRL, formatKm } from '../../domain/money';
import { formatDateBR, formatDuration, todayISO, weekdayOf } from '../../domain/dates';
import { SHIFT_TYPE_LABEL, WEEKDAY_SHORT } from '../../domain/defaults';
import { navigate } from '../../lib/router';

export function ShiftsPage() {
  const d = useData();
  const a = useActions();
  const [period, setPeriod] = usePeriod('tudo');
  const range = rangeFor(period, todayISO(d.now));
  const list = useMemo(() => d.analysis.shifts.filter((s) => inRange(s.opDate, range)), [d.analysis.shifts, range.start, range.end]); // eslint-disable-line react-hooks/exhaustive-deps
  const km = list.reduce((s, x) => s + x.km, 0);
  const minutes = list.reduce((s, x) => s + x.durationMin, 0);
  const profit = list.reduce((s, x) => s + x.profitCents, 0);

  return (
    <Page
      title="Turnos"
      subtitle="Hodômetro, duração e resultado de cada turno"
      action={
        <div className="flex gap-2">
          <IconButton icon={ArrowLeft} label="Voltar" onClick={() => navigate('inicio')} />
          {d.activeShift ? (
            <Button size="sm" variant="danger" icon={Square} onClick={a.closeShift}>
              Encerrar
            </Button>
          ) : (
            <Button size="sm" variant="income" icon={Play} onClick={a.startShift}>
              Iniciar
            </Button>
          )}
        </div>
      }
    >
      <PeriodFilter value={period} onChange={setPeriod} />
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Turnos" value={list.length} />
        <Stat label="Horas" value={formatDuration(minutes)} />
        <Stat label="km" value={formatKm(km, 0)} />
      </div>
      <Stat label="Lucro operacional dos turnos" value={formatBRL(profit)} tone={profit >= 0 ? 'income' : 'expense'} sub={minutes > 0 ? `${formatBRL((profit / minutes) * 60)} por hora` : undefined} />

      {list.length === 0 ? (
        <EmptyState icon={Bike} title="Nenhum turno no período" text="Inicie um turno pela tela inicial para registrar hodômetro e horas trabalhadas." />
      ) : (
        <Card className="divide-y divide-line/60 p-0">
          {list.map((v) => (
            <button key={v.shift.id} className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => a.showShift(v.shift.id)}>
              <div className="w-11 shrink-0 text-center">
                <p className="text-[11px] text-ink-3">{WEEKDAY_SHORT[weekdayOf(v.opDate)]}</p>
                <p className="text-base font-bold tabular">{formatDateBR(v.opDate).slice(0, 5)}</p>
              </div>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-[15px] font-medium">
                  {SHIFT_TYPE_LABEL[v.shift.type]}
                  {v.shift.status === 'ativo' && <Badge tone="income">ativo</Badge>}
                  {v.warnings.length > 0 && <Badge tone="warn">verificar</Badge>}
                </p>
                <p className="truncate text-xs text-ink-3">
                  {v.shift.startTime}–{v.shift.endTime ?? '…'} · {formatDuration(v.durationMin)} · {v.rides.length} corrida(s) · {formatKm(v.km)}
                </p>
              </div>
              <div className="text-right">
                <p className={`font-semibold tabular ${v.profitCents >= 0 ? 'text-income' : 'text-expense'}`}>{formatBRL(v.profitCents)}</p>
                <p className="text-[11px] text-ink-3 tabular">bruto {formatBRL(v.grossCents)}</p>
              </div>
            </button>
          ))}
        </Card>
      )}
    </Page>
  );
}
