import type { Expense, FuelRecord, MaintenanceCategory, Settings, Shift } from './types';
import { toMinutes, formatDateBR } from './dates';
import { isValidOdometer } from './shifts';
import { MAINTENANCE_LABEL } from './defaults';

export interface Alert {
  id: string;
  level: 'erro' | 'aviso' | 'info';
  title: string;
  detail?: string;
}

/** Verifica a sequência de leituras de hodômetro (turnos, abastecimentos e manutenções). */
export function odometerAlerts(shifts: Shift[], fuel: FuelRecord[], expenses: Expense[]): Alert[] {
  const alerts: Alert[] = [];
  const readings: { at: number; v: number; label: string; id: string }[] = [];

  for (const s of shifts) {
    if (isValidOdometer(s.odometerStart) && isValidOdometer(s.odometerEnd) && s.odometerEnd < s.odometerStart) {
      alerts.push({
        id: `shift-neg-${s.id}`,
        level: 'erro',
        title: 'Hodômetro final menor que o inicial',
        detail: `Turno de ${formatDateBR(s.startDate)} ${s.startTime}: inicial ${s.odometerStart} km, final ${s.odometerEnd} km.`,
      });
    }
    if (isValidOdometer(s.odometerStart))
      readings.push({ at: toMinutes(s.startDate, s.startTime), v: s.odometerStart, label: `início do turno de ${formatDateBR(s.startDate)}`, id: `s0-${s.id}` });
    if (isValidOdometer(s.odometerEnd) && s.endDate && s.endTime)
      readings.push({ at: toMinutes(s.endDate, s.endTime), v: s.odometerEnd, label: `fim do turno de ${formatDateBR(s.startDate)}`, id: `s1-${s.id}` });
  }
  for (const f of fuel) {
    if (isValidOdometer(f.odometer))
      readings.push({ at: toMinutes(f.date, f.time), v: f.odometer, label: `abastecimento de ${formatDateBR(f.date)}`, id: `f-${f.id}` });
  }
  for (const e of expenses) {
    if (isValidOdometer(e.odometer))
      readings.push({ at: toMinutes(e.date, '12:00'), v: e.odometer, label: `manutenção de ${formatDateBR(e.date)}`, id: `e-${e.id}` });
  }
  readings.sort((a, b) => a.at - b.at);
  for (let i = 1; i < readings.length; i++) {
    const prev = readings[i - 1];
    const cur = readings[i];
    if (cur.v + 0.05 < prev.v) {
      alerts.push({
        id: `seq-${prev.id}-${cur.id}`,
        level: 'aviso',
        title: 'Hodômetro voltou para trás',
        detail: `${cur.v} km (${cur.label}) é menor que ${prev.v} km (${prev.label}).`,
      });
    }
  }

  // Turnos sobrepostos
  const sorted = [...shifts].sort((a, b) => toMinutes(a.startDate, a.startTime) - toMinutes(b.startDate, b.startTime));
  for (let i = 1; i < sorted.length; i++) {
    const p = sorted[i - 1];
    const c = sorted[i];
    if (p.endDate && p.endTime && toMinutes(c.startDate, c.startTime) < toMinutes(p.endDate, p.endTime)) {
      alerts.push({
        id: `overlap-${p.id}-${c.id}`,
        level: 'aviso',
        title: 'Turnos sobrepostos',
        detail: `O turno de ${formatDateBR(c.startDate)} ${c.startTime} começa antes do fim do turno anterior.`,
      });
    }
  }
  return alerts;
}

export interface MaintenanceStatus {
  category: MaintenanceCategory;
  label: string;
  everyKm: number;
  lastOdometer: number | null;
  lastDate: string | null;
  kmSince: number | null;
  remainingKm: number | null;
  state: 'ok' | 'proximo' | 'vencido' | 'sem_registro';
}

export function maintenanceStatus(
  settings: Settings,
  expenses: Expense[],
  currentOdometer: number | null,
): MaintenanceStatus[] {
  return settings.maintenanceIntervals
    .filter((i) => i.everyKm > 0)
    .map((interval) => {
      const last = expenses
        .filter((e) => e.kind === 'manutencao' && e.category === interval.category && isValidOdometer(e.odometer))
        .sort((a, b) => (b.odometer as number) - (a.odometer as number))[0];
      const base: MaintenanceStatus = {
        category: interval.category,
        label: MAINTENANCE_LABEL[interval.category],
        everyKm: interval.everyKm,
        lastOdometer: last?.odometer ?? null,
        lastDate: last?.date ?? null,
        kmSince: null,
        remainingKm: null,
        state: 'sem_registro',
      };
      if (!last || currentOdometer == null) return base;
      const since = Math.max(0, currentOdometer - (last.odometer as number));
      const remaining = interval.everyKm - since;
      return {
        ...base,
        kmSince: since,
        remainingKm: remaining,
        state: remaining <= 0 ? 'vencido' : remaining <= interval.everyKm * 0.1 ? 'proximo' : 'ok',
      };
    });
}

export function backupAlert(settings: Settings, hasData: boolean, now = new Date()): Alert | null {
  if (!hasData) return null;
  const last = settings.lastBackupAt ? new Date(settings.lastBackupAt) : null;
  const days = last ? (now.getTime() - last.getTime()) / 86400000 : Infinity;
  if (days < settings.backupReminderDays) return null;
  return {
    id: 'backup',
    level: 'aviso',
    title: last ? `Último backup há ${Math.floor(days)} dia(s)` : 'Você ainda não fez nenhum backup',
    detail: 'Os dados ficam só neste aparelho. Exporte um backup JSON e guarde no iCloud/Drive.',
  };
}
