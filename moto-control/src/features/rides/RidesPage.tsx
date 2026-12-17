import { useMemo, useState } from 'react';
import { Bike, Search, Zap } from 'lucide-react';
import { useActions, useData } from '../actions';
import { Button, Card, EmptyState, Input, Page, Select } from '../../components/ui';
import { PeriodFilter, rangeFor, usePeriod } from '../../components/PeriodFilter';
import { inRange } from '../../domain/finance';
import { formatBRL } from '../../domain/money';
import { formatDateBR, todayISO, weekdayOf } from '../../domain/dates';
import { WEEKDAY_SHORT, PAYMENT_LABEL } from '../../domain/defaults';
import { RideItem } from './RideItem';

type Sort = 'recentes' | 'antigas' | 'maior' | 'menor';

export function RidesPage() {
  const d = useData();
  const a = useActions();
  const [period, setPeriod] = usePeriod('hoje');
  const [q, setQ] = useState('');
  const [type, setType] = useState<'todas' | 'urbana' | 'btn'>('todas');
  const [pay, setPay] = useState<'todos' | 'dinheiro' | 'pix' | 'outro'>('todos');
  const [sort, setSort] = useState<Sort>('recentes');
  const range = rangeFor(period, todayISO(d.now));

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    const filtered = d.analysis.rides.filter((r) => {
      if (!inRange(r.date, range)) return false;
      if (type !== 'todas' && r.type !== type) return false;
      if (pay !== 'todos' && r.payment !== pay) return false;
      if (term) {
        const hay = `${r.destinationName ?? ''} ${r.notes ?? ''} ${formatDateBR(r.date)} ${r.time} ${formatBRL(r.valueCents)} ${PAYMENT_LABEL[r.payment]}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
    const key = (r: (typeof filtered)[number]) => r.date + r.time + r.createdAt;
    filtered.sort((x, y) => {
      switch (sort) {
        case 'recentes':
          return key(y).localeCompare(key(x));
        case 'antigas':
          return key(x).localeCompare(key(y));
        case 'maior':
          return y.valueCents - x.valueCents;
        case 'menor':
          return x.valueCents - y.valueCents;
      }
    });
    return filtered;
  }, [d.analysis.rides, range.start, range.end, type, pay, q, sort]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = list.reduce((s, r) => s + r.valueCents, 0);
  const groups = useMemo(() => {
    if (sort === 'maior' || sort === 'menor') return [{ date: '', rides: list }];
    const map = new Map<string, typeof list>();
    for (const r of list) map.set(r.date, [...(map.get(r.date) ?? []), r]);
    return [...map.entries()].map(([date, rides]) => ({ date, rides }));
  }, [list, sort]);

  return (
    <Page title="Corridas" subtitle={`${list.length} corrida(s) · ${formatBRL(total)}`} action={<Button size="sm" icon={Zap} variant="income" onClick={() => a.openRide()}>Nova</Button>}>
      <PeriodFilter value={period} onChange={setPeriod} />
      <div className="relative">
        <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
        <Input placeholder="Buscar (bairro, observação, valor...)" value={q} onChange={(e) => setQ(e.target.value)} className="pl-10" />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Select value={type} onChange={(e) => setType(e.target.value as typeof type)} aria-label="Tipo">
          <option value="todas">Todos tipos</option>
          <option value="urbana">Urbana</option>
          <option value="btn">BTN</option>
        </Select>
        <Select value={pay} onChange={(e) => setPay(e.target.value as typeof pay)} aria-label="Pagamento">
          <option value="todos">Pagamento</option>
          <option value="dinheiro">Dinheiro</option>
          <option value="pix">Pix</option>
          <option value="outro">Outro</option>
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Ordenar">
          <option value="recentes">Recentes</option>
          <option value="antigas">Antigas</option>
          <option value="maior">Maior valor</option>
          <option value="menor">Menor valor</option>
        </Select>
      </div>

      {list.length === 0 ? (
        <EmptyState icon={Bike} title="Nenhuma corrida encontrada" text="Ajuste o período ou os filtros, ou registre uma nova corrida." action={<Button variant="income" onClick={() => a.openRide()}>Registrar corrida</Button>} />
      ) : (
        groups.map((g) => (
          <div key={g.date || 'all'} className="space-y-2">
            {g.date && (
              <div className="flex items-center justify-between px-1 text-[13px]">
                <span className="font-semibold text-ink-2">
                  {WEEKDAY_SHORT[weekdayOf(g.date)]}, {formatDateBR(g.date)}
                </span>
                <span className="tabular text-ink-3">
                  {g.rides.length} · {formatBRL(g.rides.reduce((s, r) => s + r.valueCents, 0))}
                </span>
              </div>
            )}
            <Card className="divide-y divide-line/60 p-0">
              {g.rides.map((r) => (
                <RideItem key={r.id} ride={r} showDate={!g.date} />
              ))}
            </Card>
          </div>
        ))
      )}
    </Page>
  );
}
