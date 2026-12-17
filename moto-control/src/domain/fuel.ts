import type { FuelRecord } from './types';
import { toMinutes } from './dates';

/* ------------------------------------------------------------------ */
/* Abastecimento: cálculo dos campos (valor, litros, preço)             */
/* ------------------------------------------------------------------ */

/**
 * Completa os campos de um abastecimento a partir de dois deles.
 * Prioridade: valor + preço -> litros; valor + litros -> preço; litros + preço -> valor.
 */
export function completeFuelFields(input: {
  totalCents?: number | null;
  liters?: number | null;
  pricePerLiterCents?: number | null;
}): { totalCents: number; liters: number; pricePerLiterCents: number } | null {
  const t = valid(input.totalCents);
  const l = valid(input.liters);
  const p = valid(input.pricePerLiterCents);
  if (t != null && p != null) return { totalCents: t, liters: round3(t / p), pricePerLiterCents: p };
  if (t != null && l != null) return { totalCents: t, liters: l, pricePerLiterCents: round3((t / l) * 1) };
  if (l != null && p != null) return { totalCents: Math.round(l * p), liters: l, pricePerLiterCents: p };
  return null;
}

function valid(n: number | null | undefined): number | null {
  return n != null && Number.isFinite(n) && n > 0 ? n : null;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/* ------------------------------------------------------------------ */
/* Consumo real: método de abastecimentos completos consecutivos        */
/* ------------------------------------------------------------------ */

export interface ConsumptionInterval {
  fromId: string;
  toId: string;
  fromOdometer: number;
  toOdometer: number;
  km: number;
  liters: number;
  kmPerLiter: number;
  costCents: number;
  partialsIncluded: number;
}

export interface ConsumptionResult {
  intervals: ConsumptionInterval[];
  /** Média ponderada (km totais / litros totais) dos intervalos válidos; null se insuficiente. */
  averageKmPerLiter: number | null;
  /** Custo real por km (centavos) nos intervalos válidos; null se insuficiente. */
  realCostPerKmCents: number | null;
  warnings: string[];
}

export function sortFuel(records: FuelRecord[]): FuelRecord[] {
  return [...records].sort(
    (a, b) => toMinutes(a.date, a.time) - toMinutes(b.date, b.time) || a.createdAt.localeCompare(b.createdAt),
  );
}

/**
 * Calcula o consumo real usando somente intervalos entre DOIS abastecimentos completos
 * consecutivos com hodômetro informado. Os litros do intervalo são a soma de todos os
 * abastecimentos posteriores ao primeiro completo até o segundo completo (inclusive),
 * o que inclui os parciais intermediários. Parciais nunca geram média isoladamente.
 */
export function computeConsumption(records: FuelRecord[]): ConsumptionResult {
  const sorted = sortFuel(records);
  const intervals: ConsumptionInterval[] = [];
  const warnings: string[] = [];

  let anchor: FuelRecord | null = null; // último completo com hodômetro
  let litersSince = 0;
  let costSince = 0;
  let partials = 0;
  let brokenChain = false; // houve completo sem hodômetro no meio

  for (const r of sorted) {
    if (anchor) {
      litersSince += r.liters;
      costSince += r.totalCents;
    }
    if (r.fillType === 'parcial') {
      if (anchor) partials++;
      continue;
    }
    // completo
    const odo = r.odometer;
    if (odo == null || !Number.isFinite(odo)) {
      // completo sem hodômetro: não serve de âncora nem de fim; reinicia a cadeia
      if (anchor) brokenChain = true;
      anchor = null;
      litersSince = 0;
      costSince = 0;
      partials = 0;
      continue;
    }
    if (anchor && !brokenChain) {
      const km = odo - (anchor.odometer as number);
      if (km <= 0) {
        warnings.push(
          `Hodômetro do abastecimento de ${r.date} (${odo} km) não é maior que o do abastecimento completo anterior (${anchor.odometer} km).`,
        );
      } else if (litersSince > 0) {
        intervals.push({
          fromId: anchor.id,
          toId: r.id,
          fromOdometer: anchor.odometer as number,
          toOdometer: odo,
          km,
          liters: litersSince,
          kmPerLiter: km / litersSince,
          costCents: costSince,
          partialsIncluded: partials,
        });
      }
    }
    anchor = r;
    brokenChain = false;
    litersSince = 0;
    costSince = 0;
    partials = 0;
  }

  const totalKm = intervals.reduce((a, i) => a + i.km, 0);
  const totalL = intervals.reduce((a, i) => a + i.liters, 0);
  const totalCost = intervals.reduce((a, i) => a + i.costCents, 0);
  return {
    intervals,
    averageKmPerLiter: totalL > 0 ? totalKm / totalL : null,
    realCostPerKmCents: totalKm > 0 ? totalCost / totalKm : null,
    warnings,
  };
}

/* ------------------------------------------------------------------ */
/* Estoque do tanque e custo do combustível consumido                   */
/* ------------------------------------------------------------------ */

export interface ConsumptionEvent {
  id: string;
  /** Minutos (época local) do momento em que o consumo é contabilizado. */
  at: number;
  km: number;
}

export interface FuelLedgerResult {
  /** custo (centavos, decimal) e litros atribuídos a cada evento de consumo */
  byEvent: Map<string, { liters: number; costCents: number }>;
  tankLiters: number;
  tankValueCents: number;
  /** Litros consumidos além do que foi registrado em abastecimentos (indica registros faltando). */
  deficitLiters: number;
  avgCostPerLiterCents: number;
  kmPerLiterUsed: number;
}

/**
 * Controle de estoque do tanque pelo método do custo médio ponderado móvel.
 *
 * - Abastecer aumenta o estoque (litros e valor), mas NÃO é despesa operacional.
 * - Rodar consome litros (km / consumo) ao custo médio do estoque naquele momento:
 *   esse é o custo de combustível atribuído ao lucro.
 * - Assim, R$ 100 abastecidos não viram R$ 100 de despesa no dia.
 */
export function computeFuelLedger(params: {
  fuel: FuelRecord[];
  consumption: ConsumptionEvent[];
  kmPerLiter: number;
  initialTankLiters: number;
  referencePriceCents: number;
}): FuelLedgerResult {
  const { kmPerLiter, referencePriceCents } = params;
  const kmpl = kmPerLiter > 0 ? kmPerLiter : 1;

  type Ev =
    | { kind: 'compra'; at: number; order: number; rec: FuelRecord }
    | { kind: 'consumo'; at: number; order: number; ev: ConsumptionEvent };
  const events: Ev[] = [
    ...params.fuel.map((rec, i) => ({ kind: 'compra' as const, at: toMinutes(rec.date, rec.time), order: i, rec })),
    ...params.consumption.map((ev, i) => ({ kind: 'consumo' as const, at: ev.at, order: i, ev })),
  ];
  // compras antes de consumos no mesmo minuto
  events.sort((a, b) => a.at - b.at || (a.kind === b.kind ? a.order - b.order : a.kind === 'compra' ? -1 : 1));

  let stockL = Math.max(0, params.initialTankLiters || 0);
  let stockValue = stockL * referencePriceCents;
  let lastPrice = referencePriceCents;
  let deficit = 0;
  const byEvent = new Map<string, { liters: number; costCents: number }>();

  for (const e of events) {
    if (e.kind === 'compra') {
      stockL += e.rec.liters;
      stockValue += e.rec.totalCents;
      if (e.rec.pricePerLiterCents > 0) lastPrice = e.rec.pricePerLiterCents;
      continue;
    }
    const need = Math.max(0, e.ev.km) / kmpl;
    let cost: number;
    if (need <= stockL + 1e-9) {
      const avg = stockL > 0 ? stockValue / stockL : lastPrice;
      cost = need * avg;
      stockL -= need;
      stockValue -= cost;
      if (stockL < 1e-9) {
        stockL = 0;
        stockValue = 0;
      }
    } else {
      const missing = need - stockL;
      cost = stockValue + missing * lastPrice;
      deficit += missing;
      stockL = 0;
      stockValue = 0;
    }
    const prev = byEvent.get(e.ev.id);
    byEvent.set(e.ev.id, {
      liters: (prev?.liters ?? 0) + need,
      costCents: (prev?.costCents ?? 0) + cost,
    });
  }

  return {
    byEvent,
    tankLiters: stockL,
    tankValueCents: stockValue,
    deficitLiters: deficit,
    avgCostPerLiterCents: stockL > 0 ? stockValue / stockL : lastPrice,
    kmPerLiterUsed: kmpl,
  };
}

/** Estatísticas simples de compras de combustível. */
export function fuelPurchaseStats(records: FuelRecord[]) {
  const liters = records.reduce((a, r) => a + r.liters, 0);
  const spent = records.reduce((a, r) => a + r.totalCents, 0);
  return {
    count: records.length,
    liters,
    spentCents: spent,
    avgPricePerLiterCents: liters > 0 ? spent / liters : null,
  };
}
