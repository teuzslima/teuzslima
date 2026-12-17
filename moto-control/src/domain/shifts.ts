import type { Ride, Shift, ShiftType } from './types';
import { toMinutes } from './dates';

export type KmSource = 'hodometro' | 'corridas' | 'sem_dados';

export interface ShiftKm {
  km: number;
  source: KmSource;
  /** km com passageiro (soma das corridas com km informado) */
  passengerKm: number;
  /** km sem passageiro (só quando o hodômetro do turno e km das corridas estão disponíveis) */
  deadheadKm: number | null;
  warnings: string[];
}

/** Sugere o tipo de turno pela hora de início. */
export function suggestShiftType(time: string): ShiftType {
  const h = Number(time.slice(0, 2));
  if (h >= 5 && h < 12) return 'manha';
  if (h >= 17 && h <= 23) return 'noite';
  if (h >= 0 && h < 5) return 'madrugada';
  return 'personalizado';
}

export function isValidOdometer(v: number | null | undefined): v is number {
  return v != null && Number.isFinite(v) && v >= 0;
}

/**
 * Distância do turno, evitando dupla contagem:
 * - Se o hodômetro inicial e final do turno são válidos, ESSA é a distância do turno.
 *   As distâncias das corridas NÃO são somadas novamente (servem só para análise).
 * - Sem hodômetro (ou inconsistente), usa a soma das distâncias das corridas do turno.
 */
export function shiftKm(shift: Shift, rides: Ride[]): ShiftKm {
  const warnings: string[] = [];
  const passengerKm = rides.reduce((a, r) => a + (r.km && r.km > 0 ? r.km : 0), 0);
  const hasRideKm = rides.some((r) => r.km != null && r.km > 0);
  const s = shift.odometerStart;
  const e = shift.odometerEnd;

  if (isValidOdometer(s) && isValidOdometer(e)) {
    if (e >= s) {
      const km = e - s;
      if (hasRideKm && passengerKm > km + 0.05) {
        warnings.push(
          `A soma das corridas (${passengerKm.toFixed(1)} km) é maior que a distância do hodômetro (${km.toFixed(1)} km).`,
        );
      }
      return {
        km,
        source: 'hodometro',
        passengerKm,
        deadheadKm: hasRideKm ? Math.max(0, km - passengerKm) : null,
        warnings,
      };
    }
    warnings.push(`Hodômetro final (${e}) é menor que o inicial (${s}).`);
  }
  if (passengerKm > 0) return { km: passengerKm, source: 'corridas', passengerKm, deadheadKm: null, warnings };
  return { km: 0, source: 'sem_dados', passengerKm, deadheadKm: null, warnings };
}

/** Duração do turno em minutos (atravessa a meia-noite corretamente). */
export function shiftDurationMinutes(shift: Shift, now: Date = new Date()): number {
  const start = toMinutes(shift.startDate, shift.startTime);
  const end =
    shift.endDate && shift.endTime
      ? toMinutes(shift.endDate, shift.endTime)
      : Math.round(now.getTime() / 60000);
  return Math.max(0, end - start);
}

/** Verifica se um horário (data/hora) cai dentro do intervalo do turno. */
export function isWithinShift(shift: Shift, date: string, time: string, now: Date = new Date()): boolean {
  const t = toMinutes(date, time);
  const start = toMinutes(shift.startDate, shift.startTime);
  const end =
    shift.endDate && shift.endTime
      ? toMinutes(shift.endDate, shift.endTime)
      : Math.round(now.getTime() / 60000);
  return t >= start && t <= end;
}

/** Validações ao encerrar ou editar turno. Retorna lista de erros (bloqueantes). */
export function validateShiftClose(shift: Shift, endDate: string, endTime: string, odometerEnd?: number | null) {
  const errors: string[] = [];
  if (toMinutes(endDate, endTime) < toMinutes(shift.startDate, shift.startTime)) {
    errors.push('O horário de encerramento é anterior ao início do turno.');
  }
  if (isValidOdometer(odometerEnd) && isValidOdometer(shift.odometerStart) && odometerEnd < shift.odometerStart) {
    errors.push(`Hodômetro final (${odometerEnd}) é inferior ao inicial (${shift.odometerStart}).`);
  }
  return errors;
}

/** Garante que não existe mais de um turno ativo. */
export function canStartShift(shifts: Shift[]): { ok: boolean; reason?: string } {
  const active = shifts.find((s) => s.status === 'ativo');
  if (active) return { ok: false, reason: 'Já existe um turno ativo. Encerre-o antes de iniciar outro.' };
  return { ok: true };
}

/** Último hodômetro conhecido (para sugerir no início do próximo turno). */
export function lastKnownOdometer(shifts: Shift[], fuelOdometers: { date: string; time: string; odometer?: number | null }[]) {
  const candidates: { at: number; v: number }[] = [];
  for (const s of shifts) {
    if (isValidOdometer(s.odometerEnd) && s.endDate && s.endTime)
      candidates.push({ at: toMinutes(s.endDate, s.endTime), v: s.odometerEnd });
    if (isValidOdometer(s.odometerStart)) candidates.push({ at: toMinutes(s.startDate, s.startTime), v: s.odometerStart });
  }
  for (const f of fuelOdometers) {
    if (isValidOdometer(f.odometer)) candidates.push({ at: toMinutes(f.date, f.time), v: f.odometer });
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.at - a.at);
  return candidates[0].v;
}
