import { addDays, differenceInCalendarDays, format, parse, parseISO } from 'date-fns';

/** Data local (yyyy-MM-dd) + hora (HH:mm) -> Date local. */
export function toDate(date: string, time = '00:00'): Date {
  return parse(`${date} ${time}`, 'yyyy-MM-dd HH:mm', new Date(0));
}

/** Minutos desde a época, usando data/hora locais. Útil para ordenar e calcular durações. */
export function toMinutes(date: string, time = '00:00'): number {
  return Math.round(toDate(date, time).getTime() / 60000);
}

export function todayISO(now = new Date()): string {
  return format(now, 'yyyy-MM-dd');
}

export function nowTime(now = new Date()): string {
  return format(now, 'HH:mm');
}

export function formatDateBR(date: string | null | undefined): string {
  if (!date) return '—';
  return format(parseISO(date), 'dd/MM/yyyy');
}

export function formatDateShort(date: string): string {
  return format(parseISO(date), 'dd/MM');
}

export function weekdayOf(date: string): number {
  return parseISO(date).getDay();
}

export function addDaysISO(date: string, days: number): string {
  return format(addDays(parseISO(date), days), 'yyyy-MM-dd');
}

export function daysBetweenInclusive(start: string, end: string): number {
  return differenceInCalendarDays(parseISO(end), parseISO(start)) + 1;
}

/** Lista de datas ISO de start até end (inclusive). */
export function eachDay(start: string, end: string): string[] {
  const out: string[] = [];
  const n = daysBetweenInclusive(start, end);
  for (let i = 0; i < n; i++) out.push(addDaysISO(start, i));
  return out;
}

export function hourOf(time: string): number {
  return Number(time.slice(0, 2));
}

export function formatDuration(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes < 0) return '—';
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return `${h}h${String(m).padStart(2, '0')}`;
}

/** Segunda-feira (ISO) da semana da data. */
export function weekStartISO(date: string): string {
  const d = parseISO(date);
  const diff = (d.getDay() + 6) % 7;
  return format(addDays(d, -diff), 'yyyy-MM-dd');
}
