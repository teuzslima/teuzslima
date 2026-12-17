import type { Expense, FuelRecord, Ride, Settings, Shift } from './types';
import { toMinutes } from './dates';
import { shiftDurationMinutes, shiftKm, type KmSource } from './shifts';
import { computeConsumption, computeFuelLedger, type ConsumptionEvent } from './fuel';
import { tariffPeriod } from './tariffs';

/* ------------------------------------------------------------------ */
/* Fórmulas básicas (testadas isoladamente)                             */
/* ------------------------------------------------------------------ */

/** Custo teórico por km (centavos) = preço do litro / km por litro. */
export function theoreticalCostPerKmCents(pricePerLiterCents: number, kmPerLiter: number): number {
  if (!(kmPerLiter > 0)) return 0;
  return pricePerLiterCents / kmPerLiter;
}

/** Custo do combustível consumido para uma distância (centavos decimais). */
export function fuelCostForKm(km: number, pricePerLiterCents: number, kmPerLiter: number): number {
  return Math.max(0, km) * theoreticalCostPerKmCents(pricePerLiterCents, kmPerLiter);
}

/** Reserva de manutenção = km × reserva por km. */
export function maintenanceReserveCents(km: number, reservePerKmCents: number): number {
  return Math.max(0, km) * reservePerKmCents;
}

/** Lucro operacional = bruto − combustível consumido − reserva de manutenção. */
export function operationalProfitCents(grossCents: number, fuelCostCents: number, reserveCents: number): number {
  return grossCents - fuelCostCents - reserveCents;
}

/* ------------------------------------------------------------------ */
/* Motor de análise                                                     */
/* ------------------------------------------------------------------ */

export interface DataSet {
  rides: Ride[];
  shifts: Shift[];
  fuel: FuelRecord[];
  expenses: Expense[];
  settings: Settings;
}

export interface RideView extends Ride {
  /** Dia operacional: data de início do turno (se vinculada) ou data da corrida. */
  opDate: string;
  period: 'normal' | 'madrugada';
}

export interface ShiftView {
  shift: Shift;
  opDate: string;
  rides: RideView[];
  grossCents: number;
  km: number;
  kmSource: KmSource;
  passengerKm: number;
  deadheadKm: number | null;
  fuelLiters: number;
  fuelCostCents: number;
  reserveCents: number;
  profitCents: number;
  durationMin: number;
  profitPerHourCents: number | null;
  warnings: string[];
}

export interface DayView {
  date: string;
  grossCents: number;
  rides: number;
  km: number;
  fuelCostCents: number;
  reserveCents: number;
  profitCents: number;
  minutes: number;
}

export interface Analysis {
  rides: RideView[];
  shifts: ShiftView[];
  /** Corridas sem turno: cada uma é uma unidade de consumo própria */
  orphanRides: { ride: RideView; fuelCostCents: number; reserveCents: number }[];
  days: Map<string, DayView>;
  kmPerLiterUsed: number;
  kmPerLiterIsReal: boolean;
  consumption: ReturnType<typeof computeConsumption>;
  tank: { liters: number; valueCents: number; deficitLiters: number; avgCostPerLiterCents: number };
  /** Custo médio por km (combustível) efetivamente usado nos cálculos */
  fuelCostPerKmCents: number;
}

function rideOrder(r: Ride) {
  return toMinutes(r.date, r.time);
}

/** Constrói a análise completa sobre TODOS os dados (o filtro de período é aplicado depois). */
export function analyze(data: DataSet, now: Date = new Date()): Analysis {
  const { settings } = data;
  const consumption = computeConsumption(data.fuel);
  const kmPerLiterIsReal = consumption.averageKmPerLiter != null;
  const kmPerLiter = consumption.averageKmPerLiter ?? settings.referenceKmPerLiter;

  const shiftById = new Map(data.shifts.map((s) => [s.id, s]));
  const ridesByShift = new Map<string, RideView[]>();
  const rides: RideView[] = data.rides
    .map((r) => {
      const sh = r.shiftId ? shiftById.get(r.shiftId) : undefined;
      return {
        ...r,
        opDate: sh ? sh.startDate : r.date,
        period: tariffPeriod(r.time, settings),
      } as RideView;
    })
    .sort((a, b) => rideOrder(a) - rideOrder(b));

  for (const r of rides) {
    if (r.shiftId && shiftById.has(r.shiftId)) {
      const list = ridesByShift.get(r.shiftId) ?? [];
      list.push(r);
      ridesByShift.set(r.shiftId, list);
    }
  }

  // Eventos de consumo: 1 por turno (km do turno) + 1 por corrida avulsa com km
  const events: ConsumptionEvent[] = [];
  const shiftKmMap = new Map<string, ReturnType<typeof shiftKm>>();
  for (const s of data.shifts) {
    const list = ridesByShift.get(s.id) ?? [];
    const k = shiftKm(s, list);
    shiftKmMap.set(s.id, k);
    const lastRide = list.length ? list[list.length - 1] : null;
    const at =
      s.endDate && s.endTime
        ? toMinutes(s.endDate, s.endTime)
        : lastRide
          ? rideOrder(lastRide)
          : toMinutes(s.startDate, s.startTime);
    if (k.km > 0) events.push({ id: `shift:${s.id}`, at, km: k.km });
  }
  const orphan = rides.filter((r) => !r.shiftId || !shiftById.has(r.shiftId));
  for (const r of orphan) {
    if (r.km && r.km > 0) events.push({ id: `ride:${r.id}`, at: rideOrder(r), km: r.km });
  }

  const ledger = computeFuelLedger({
    fuel: data.fuel,
    consumption: events,
    kmPerLiter,
    initialTankLiters: settings.initialTankLiters,
    referencePriceCents: settings.referenceFuelPriceCents,
  });

  const reservePerKm = settings.maintenanceReservePerKmCents;
  const shifts: ShiftView[] = data.shifts
    .map((s) => {
      const list = ridesByShift.get(s.id) ?? [];
      const k = shiftKmMap.get(s.id)!;
      const fuel = ledger.byEvent.get(`shift:${s.id}`) ?? { liters: 0, costCents: 0 };
      const gross = list.reduce((a, r) => a + r.valueCents, 0);
      const reserve = maintenanceReserveCents(k.km, reservePerKm);
      const profit = operationalProfitCents(gross, fuel.costCents, reserve);
      const duration = shiftDurationMinutes(s, now);
      return {
        shift: s,
        opDate: s.startDate,
        rides: list,
        grossCents: gross,
        km: k.km,
        kmSource: k.source,
        passengerKm: k.passengerKm,
        deadheadKm: k.deadheadKm,
        fuelLiters: fuel.liters,
        fuelCostCents: fuel.costCents,
        reserveCents: reserve,
        profitCents: profit,
        durationMin: duration,
        profitPerHourCents: duration >= 1 ? (profit / duration) * 60 : null,
        warnings: k.warnings,
      };
    })
    .sort(
      (a, b) =>
        toMinutes(b.shift.startDate, b.shift.startTime) - toMinutes(a.shift.startDate, a.shift.startTime),
    );

  const orphanRides = orphan.map((r) => {
    const fuel = ledger.byEvent.get(`ride:${r.id}`) ?? { liters: 0, costCents: 0 };
    return { ride: r, fuelCostCents: fuel.costCents, reserveCents: maintenanceReserveCents(r.km ?? 0, reservePerKm) };
  });

  // Agregação diária por dia operacional
  const days = new Map<string, DayView>();
  const day = (date: string) => {
    let d = days.get(date);
    if (!d) {
      d = { date, grossCents: 0, rides: 0, km: 0, fuelCostCents: 0, reserveCents: 0, profitCents: 0, minutes: 0 };
      days.set(date, d);
    }
    return d;
  };
  for (const sv of shifts) {
    const d = day(sv.opDate);
    d.grossCents += sv.grossCents;
    d.rides += sv.rides.length;
    d.km += sv.km;
    d.fuelCostCents += sv.fuelCostCents;
    d.reserveCents += sv.reserveCents;
    d.profitCents += sv.profitCents;
    d.minutes += sv.durationMin;
  }
  for (const o of orphanRides) {
    const d = day(o.ride.opDate);
    d.grossCents += o.ride.valueCents;
    d.rides += 1;
    d.km += o.ride.km ?? 0;
    d.fuelCostCents += o.fuelCostCents;
    d.reserveCents += o.reserveCents;
    d.profitCents += operationalProfitCents(o.ride.valueCents, o.fuelCostCents, o.reserveCents);
  }

  const totalKm = [...days.values()].reduce((a, d) => a + d.km, 0);
  const totalFuel = [...days.values()].reduce((a, d) => a + d.fuelCostCents, 0);

  return {
    rides,
    shifts,
    orphanRides,
    days,
    kmPerLiterUsed: kmPerLiter,
    kmPerLiterIsReal,
    consumption,
    tank: {
      liters: ledger.tankLiters,
      valueCents: ledger.tankValueCents,
      deficitLiters: ledger.deficitLiters,
      avgCostPerLiterCents: ledger.avgCostPerLiterCents,
    },
    fuelCostPerKmCents:
      totalKm > 0 ? totalFuel / totalKm : theoreticalCostPerKmCents(ledger.avgCostPerLiterCents, kmPerLiter),
  };
}

/* ------------------------------------------------------------------ */
/* Resumo por período                                                   */
/* ------------------------------------------------------------------ */

export interface DateRange {
  start: string | null; // inclusive, null = sem limite
  end: string | null; // inclusive
}

export function inRange(date: string, range: DateRange): boolean {
  if (range.start && date < range.start) return false;
  if (range.end && date > range.end) return false;
  return true;
}

export interface PeriodSummary {
  grossCents: number;
  rideCount: number;
  avgPerRideCents: number | null;
  km: number;
  fuelCostCents: number;
  reserveCents: number;
  operationalProfitCents: number;
  otherExpensesCents: number;
  /** Lucro operacional − despesas adicionais */
  netAfterExpensesCents: number;
  fuelPurchasedCents: number;
  litersPurchased: number;
  maintenancePaidCents: number;
  /** Fluxo de caixa real: entradas − todas as saídas de dinheiro */
  cashFlowCents: number;
  minutesWorked: number;
  profitPerHourCents: number | null;
  avgProfitPerRideCents: number | null;
  bestDay: DayView | null;
  bestShift: ShiftView | null;
  shiftCount: number;
  days: DayView[];
  shifts: ShiftView[];
  rides: RideView[];
}

export function summarize(a: Analysis, data: DataSet, range: DateRange): PeriodSummary {
  const days = [...a.days.values()].filter((d) => inRange(d.date, range)).sort((x, y) => x.date.localeCompare(y.date));
  const shifts = a.shifts.filter((s) => inRange(s.opDate, range));
  const rides = a.rides.filter((r) => inRange(r.opDate, range));

  const gross = days.reduce((s, d) => s + d.grossCents, 0);
  const km = days.reduce((s, d) => s + d.km, 0);
  const fuelCost = days.reduce((s, d) => s + d.fuelCostCents, 0);
  const reserve = days.reduce((s, d) => s + d.reserveCents, 0);
  const profit = days.reduce((s, d) => s + d.profitCents, 0);
  const minutes = shifts.reduce((s, x) => s + x.durationMin, 0);

  const fuelInRange = data.fuel.filter((f) => inRange(f.date, range));
  const expInRange = data.expenses.filter((e) => inRange(e.date, range));
  const maintenancePaid = expInRange.filter((e) => e.kind === 'manutencao').reduce((s, e) => s + e.valueCents, 0);
  const other = expInRange.filter((e) => e.kind === 'outra').reduce((s, e) => s + e.valueCents, 0);
  const fuelPurchased = fuelInRange.reduce((s, f) => s + f.totalCents, 0);

  const bestDay = days.filter((d) => d.rides > 0).reduce<DayView | null>((b, d) => (!b || d.profitCents > b.profitCents ? d : b), null);
  const closed = shifts.filter((s) => s.shift.status === 'encerrado' && s.rides.length > 0);
  const bestShift = closed.reduce<ShiftView | null>((b, s) => (!b || s.profitCents > b.profitCents ? s : b), null);

  return {
    grossCents: gross,
    rideCount: rides.length,
    avgPerRideCents: rides.length ? gross / rides.length : null,
    km,
    fuelCostCents: fuelCost,
    reserveCents: reserve,
    operationalProfitCents: profit,
    otherExpensesCents: other,
    netAfterExpensesCents: profit - other,
    fuelPurchasedCents: fuelPurchased,
    litersPurchased: fuelInRange.reduce((s, f) => s + f.liters, 0),
    maintenancePaidCents: maintenancePaid,
    cashFlowCents: gross - fuelPurchased - maintenancePaid - other,
    minutesWorked: minutes,
    profitPerHourCents: minutes >= 30 ? (profit / minutes) * 60 : null,
    avgProfitPerRideCents: rides.length ? profit / rides.length : null,
    bestDay,
    bestShift,
    shiftCount: shifts.length,
    days,
    shifts,
    rides,
  };
}

/* ------------------------------------------------------------------ */
/* Reserva de manutenção (provisão x pagamentos reais)                  */
/* ------------------------------------------------------------------ */

export interface ReserveBalance {
  accumulatedCents: number;
  paidCents: number;
  /** saldo da provisão = acumulado − pago. Negativo = manutenção acima do provisionado. */
  balanceCents: number;
}

/**
 * A reserva é uma PROVISÃO, já descontada do lucro operacional km a km.
 * Pagamentos reais de manutenção consomem essa provisão e não são descontados
 * do lucro operacional novamente (evita custo em dobro).
 */
export function reserveBalance(a: Analysis, expenses: Expense[]): ReserveBalance {
  const accumulated = [...a.days.values()].reduce((s, d) => s + d.reserveCents, 0);
  const paid = expenses.filter((e) => e.kind === 'manutencao').reduce((s, e) => s + e.valueCents, 0);
  return { accumulatedCents: accumulated, paidCents: paid, balanceCents: accumulated - paid };
}
