import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { db } from '../db/db';
import { DEFAULT_SETTINGS } from '../domain/defaults';
import { analyze, type DataSet } from '../domain/finance';
import type { Settings } from '../domain/types';

/** Dados reativos do IndexedDB: qualquer alteração atualiza a interface automaticamente. */
export function useAppData() {
  const rides = useLiveQuery(() => db.rides.toArray(), []);
  const shifts = useLiveQuery(() => db.shifts.toArray(), []);
  const fuel = useLiveQuery(() => db.fuel.toArray(), []);
  const expenses = useLiveQuery(() => db.expenses.toArray(), []);
  const settingsRow = useLiveQuery(() => db.settings.get('main'), []);
  const loading = rides === undefined || shifts === undefined || fuel === undefined || expenses === undefined;

  const settings: Settings = useMemo(() => ({ ...DEFAULT_SETTINGS, ...(settingsRow ?? {}) }), [settingsRow]);
  const data: DataSet = useMemo(
    () => ({ rides: rides ?? [], shifts: shifts ?? [], fuel: fuel ?? [], expenses: expenses ?? [], settings }),
    [rides, shifts, fuel, expenses, settings],
  );
  const now = useNow(60_000);
  const analysis = useMemo(() => analyze(data, now), [data, now]);
  const activeShift = data.shifts.find((s) => s.status === 'ativo') ?? null;
  return { ...data, data, analysis, loading, activeShift, now };
}

/** Relógio que atualiza a cada `ms` (para turno ativo, tarifa atual etc.). */
export function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}
