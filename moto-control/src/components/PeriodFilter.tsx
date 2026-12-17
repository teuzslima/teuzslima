import { useEffect, useState } from 'react';
import { addDaysISO, formatDateBR, todayISO } from '../domain/dates';
import type { DateRange } from '../domain/finance';
import { Chips, Field, Input } from './ui';

export type PeriodKey = 'hoje' | '7d' | '30d' | 'mes' | 'tudo' | 'custom';

export const PERIOD_OPTIONS: { value: PeriodKey; label: string }[] = [
  { value: 'hoje', label: 'Hoje' },
  { value: '7d', label: '7 dias' },
  { value: '30d', label: '30 dias' },
  { value: 'mes', label: 'Este mês' },
  { value: 'tudo', label: 'Período completo' },
  { value: 'custom', label: 'Personalizado' },
];

export interface PeriodState {
  key: PeriodKey;
  customStart: string;
  customEnd: string;
}

export function rangeFor(p: PeriodState, today = todayISO()): DateRange {
  switch (p.key) {
    case 'hoje':
      return { start: today, end: today };
    case '7d':
      return { start: addDaysISO(today, -6), end: today };
    case '30d':
      return { start: addDaysISO(today, -29), end: today };
    case 'mes':
      return { start: `${today.slice(0, 7)}-01`, end: today };
    case 'tudo':
      return { start: null, end: null };
    case 'custom':
      return { start: p.customStart || null, end: p.customEnd || null };
  }
}

export function describeRange(r: DateRange) {
  if (!r.start && !r.end) return 'Todo o histórico';
  if (r.start === r.end) return formatDateBR(r.start);
  return `${r.start ? formatDateBR(r.start) : 'início'} – ${r.end ? formatDateBR(r.end) : 'hoje'}`;
}

const KEY = 'moto-control:period';

/** Preferência de período (apenas preferência de interface; nenhum dado financeiro). */
export function usePeriod(defaultKey: PeriodKey = 'hoje') {
  const [state, setState] = useState<PeriodState>(() => {
    try {
      const raw = sessionStorage.getItem(KEY);
      if (raw) return JSON.parse(raw) as PeriodState;
    } catch {
      /* ignore */
    }
    return { key: defaultKey, customStart: addDaysISO(todayISO(), -6), customEnd: todayISO() };
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* ignore */
    }
  }, [state]);
  return [state, setState] as const;
}

export function PeriodFilter({ value, onChange }: { value: PeriodState; onChange: (v: PeriodState) => void }) {
  return (
    <div className="space-y-3">
      <Chips value={value.key} onChange={(key) => onChange({ ...value, key })} options={PERIOD_OPTIONS} />
      {value.key === 'custom' && (
        <div className="grid grid-cols-2 gap-2 animate-rise">
          <Field label="De">
            <Input type="date" value={value.customStart} onChange={(e) => onChange({ ...value, customStart: e.target.value })} />
          </Field>
          <Field label="Até">
            <Input type="date" value={value.customEnd} onChange={(e) => onChange({ ...value, customEnd: e.target.value })} />
          </Field>
        </div>
      )}
    </div>
  );
}
