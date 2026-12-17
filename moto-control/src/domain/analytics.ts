import type { Analysis, DayView, PeriodSummary } from './finance';
import { eachDay, formatDateShort, hourOf, weekdayOf, weekStartISO } from './dates';
import { WEEKDAY_LABEL, WEEKDAY_SHORT, RIDE_TYPE_LABEL } from './defaults';
import { formatBRL, formatNumber, formatPerKm } from './money';

/* ------------------------------------------------------------------ */
/* Séries para gráficos (somente dados reais)                           */
/* ------------------------------------------------------------------ */

export interface DailyPoint {
  date: string;
  label: string;
  gross: number; // reais
  profit: number;
  km: number;
  fuelCost: number;
  fuelPurchased: number;
  cumulativeProfit: number;
}

/**
 * Série diária entre o primeiro e o último dia com dados dentro do período
 * (dias sem trabalho aparecem como zero, não são inventados valores).
 */
export function dailySeries(summary: PeriodSummary, fuelByDate: Map<string, number>): DailyPoint[] {
  const dates = [...summary.days.map((d) => d.date), ...fuelByDate.keys()].sort();
  if (!dates.length) return [];
  const first = dates[0];
  const last = dates[dates.length - 1];
  const map = new Map(summary.days.map((d) => [d.date, d]));
  let cum = 0;
  return eachDay(first, last).map((date) => {
    const d = map.get(date);
    const profit = (d?.profitCents ?? 0) / 100;
    cum += profit;
    return {
      date,
      label: formatDateShort(date),
      gross: (d?.grossCents ?? 0) / 100,
      profit,
      km: d?.km ?? 0,
      fuelCost: (d?.fuelCostCents ?? 0) / 100,
      fuelPurchased: (fuelByDate.get(date) ?? 0) / 100,
      cumulativeProfit: cum,
    };
  });
}

export function ridesByHour(summary: PeriodSummary) {
  const buckets = Array.from({ length: 24 }, (_, h) => ({ hour: h, label: `${String(h).padStart(2, '0')}h`, count: 0, revenue: 0 }));
  for (const r of summary.rides) {
    const b = buckets[hourOf(r.time)];
    b.count++;
    b.revenue += r.valueCents / 100;
  }
  return buckets;
}

export function byWeekday(summary: PeriodSummary) {
  const rows = WEEKDAY_SHORT.map((label, i) => ({
    weekday: i,
    label,
    count: 0,
    revenue: 0,
    profit: 0,
    workedDays: 0,
    avgProfitPerWorkedDay: 0,
  }));
  for (const d of summary.days) {
    const row = rows[weekdayOf(d.date)];
    row.count += d.rides;
    row.revenue += d.grossCents / 100;
    row.profit += d.profitCents / 100;
    if (d.rides > 0) row.workedDays++;
  }
  for (const r of rows) r.avgProfitPerWorkedDay = r.workedDays ? r.profit / r.workedDays : 0;
  // exibir de segunda a domingo
  return [...rows.slice(1), rows[0]];
}

export function typeSplit(summary: PeriodSummary) {
  const res = { urbana: { count: 0, revenue: 0 }, btn: { count: 0, revenue: 0 } };
  for (const r of summary.rides) {
    res[r.type].count++;
    res[r.type].revenue += r.valueCents / 100;
  }
  return [
    { key: 'urbana', name: RIDE_TYPE_LABEL.urbana, ...res.urbana },
    { key: 'btn', name: RIDE_TYPE_LABEL.btn, ...res.btn },
  ];
}

export function midnightSplit(summary: PeriodSummary) {
  const res = { normal: { count: 0, revenue: 0 }, madrugada: { count: 0, revenue: 0 } };
  for (const r of summary.rides) {
    res[r.period].count++;
    res[r.period].revenue += r.valueCents / 100;
  }
  return [
    { key: 'normal', name: 'Antes de 00h', ...res.normal },
    { key: 'madrugada', name: 'Após 00h', ...res.madrugada },
  ];
}

/* ------------------------------------------------------------------ */
/* Inteligência do Mototáxi                                             */
/* ------------------------------------------------------------------ */

export interface Insight {
  id: string;
  question: string;
  answer: string;
  detail?: string;
  sufficient: boolean;
}

const MIN_RIDES = 5;

function insufficient(id: string, question: string, detail: string): Insight {
  return { id, question, answer: 'Dados insuficientes', detail, sufficient: false };
}

/** Agrupa dias por semana (segunda a domingo). */
export function weeklyTotals(days: DayView[]) {
  const map = new Map<string, { week: string; profitCents: number; minutes: number; rides: number; workedDays: number }>();
  for (const d of days) {
    const w = weekStartISO(d.date);
    const row = map.get(w) ?? { week: w, profitCents: 0, minutes: 0, rides: 0, workedDays: 0 };
    row.profitCents += d.profitCents;
    row.minutes += d.minutes;
    row.rides += d.rides;
    if (d.rides > 0) row.workedDays++;
    map.set(w, row);
  }
  return [...map.values()].sort((a, b) => a.week.localeCompare(b.week));
}

function slope(ys: number[]): number {
  const n = ys.length;
  const xm = (n - 1) / 2;
  const ym = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  ys.forEach((y, x) => {
    num += (x - xm) * (y - ym);
    den += (x - xm) ** 2;
  });
  return den ? num / den : 0;
}

export function buildInsights(summary: PeriodSummary, analysis: Analysis): Insight[] {
  const out: Insight[] = [];
  const rides = summary.rides;

  // 1. Horário de maior faturamento
  {
    const q = 'Qual horário gera maior faturamento?';
    if (rides.length < MIN_RIDES) out.push(insufficient('hour', q, `Registre ao menos ${MIN_RIDES} corridas (há ${rides.length}).`));
    else {
      const best = [...ridesByHour(summary)].sort((a, b) => b.revenue - a.revenue)[0];
      out.push({
        id: 'hour',
        question: q,
        answer: `Entre ${best.label} e ${String((best.hour + 1) % 24).padStart(2, '0')}h`,
        detail: `${formatBRL(best.revenue * 100)} em ${best.count} corrida(s) nessa faixa.`,
        sufficient: true,
      });
    }
  }

  // 2. Dia da semana mais lucrativo (média por dia trabalhado)
  const wd = byWeekday(summary).filter((r) => r.workedDays > 0);
  {
    const q = 'Qual dia da semana é mais lucrativo?';
    if (wd.length < 2) out.push(insufficient('weekday', q, 'É preciso ter trabalhado em pelo menos 2 dias da semana diferentes.'));
    else {
      const best = [...wd].sort((a, b) => b.avgProfitPerWorkedDay - a.avgProfitPerWorkedDay)[0];
      out.push({
        id: 'weekday',
        question: q,
        answer: WEEKDAY_LABEL[best.weekday],
        detail: `Lucro médio de ${formatBRL(best.avgProfitPerWorkedDay * 100)} por dia trabalhado (${best.workedDays} dia(s)).`,
        sufficient: true,
      });
    }
  }

  // 3. Sábado x domingo
  {
    const q = 'Sábado ou domingo rende mais?';
    const all = byWeekday(summary);
    const sat = all.find((r) => r.weekday === 6)!;
    const sun = all.find((r) => r.weekday === 0)!;
    if (!sat.workedDays || !sun.workedDays) out.push(insufficient('weekend', q, 'Trabalhe e registre pelo menos um sábado e um domingo.'));
    else {
      const satBetter = sat.avgProfitPerWorkedDay >= sun.avgProfitPerWorkedDay;
      out.push({
        id: 'weekend',
        question: q,
        answer: sat.avgProfitPerWorkedDay === sun.avgProfitPerWorkedDay ? 'Empate' : satBetter ? 'Sábado' : 'Domingo',
        detail: `Sábado: ${formatBRL(sat.avgProfitPerWorkedDay * 100)}/dia (${sat.workedDays}) · Domingo: ${formatBRL(sun.avgProfitPerWorkedDay * 100)}/dia (${sun.workedDays}).`,
        sufficient: true,
      });
    }
  }

  // 4. Faturamento médio por turno
  {
    const q = 'Qual o faturamento médio por turno?';
    const closed = summary.shifts.filter((s) => s.shift.status === 'encerrado');
    if (!closed.length) out.push(insufficient('shift', q, 'Encerre ao menos um turno.'));
    else {
      const gross = closed.reduce((a, s) => a + s.grossCents, 0) / closed.length;
      const profit = closed.reduce((a, s) => a + s.profitCents, 0) / closed.length;
      out.push({
        id: 'shift',
        question: q,
        answer: formatBRL(gross),
        detail: `Lucro operacional médio de ${formatBRL(profit)} em ${closed.length} turno(s).`,
        sufficient: true,
      });
    }
  }

  // 5. Tipo de corrida
  {
    const q = 'Qual tipo de corrida gera maior receita?';
    if (rides.length < MIN_RIDES) out.push(insufficient('type', q, `Registre ao menos ${MIN_RIDES} corridas.`));
    else {
      const [u, b] = typeSplit(summary);
      const best = u.revenue >= b.revenue ? u : b;
      const total = u.revenue + b.revenue;
      out.push({
        id: 'type',
        question: q,
        answer: best.name,
        detail: `${formatBRL(best.revenue * 100)} (${total ? Math.round((best.revenue / total) * 100) : 0}% da receita, ${best.count} corridas). Urbana: ${u.count} · BTN: ${b.count}.`,
        sufficient: true,
      });
    }
  }

  // 5b. Destino mais rentável
  {
    const q = 'Qual bairro/destino gera mais receita?';
    const map = new Map<string, { count: number; revenue: number }>();
    for (const r of rides) {
      if (!r.destinationName) continue;
      const row = map.get(r.destinationName) ?? { count: 0, revenue: 0 };
      row.count++;
      row.revenue += r.valueCents;
      map.set(r.destinationName, row);
    }
    const withDest = [...map.values()].reduce((a, x) => a + x.count, 0);
    if (withDest < MIN_RIDES) out.push(insufficient('dest', q, `Registre ao menos ${MIN_RIDES} corridas escolhendo o destino da tabela (há ${withDest}).`));
    else {
      const top = [...map.entries()].sort((a, b) => b[1].revenue - a[1].revenue).slice(0, 3);
      out.push({
        id: 'dest',
        question: q,
        answer: top[0][0],
        detail: top.map(([n, x]) => `${n}: ${formatBRL(x.revenue)} (${x.count})`).join(' · '),
        sufficient: true,
      });
    }
  }

  // 6. Ganho por hora
  {
    const q = 'Quanto ganho por hora?';
    if (summary.profitPerHourCents == null) out.push(insufficient('hourly', q, 'Registre turnos com início e fim (mínimo 30 minutos).'));
    else {
      const grossHour = (summary.shifts.reduce((a, s) => a + s.grossCents, 0) / summary.minutesWorked) * 60;
      out.push({
        id: 'hourly',
        question: q,
        answer: `${formatBRL(summary.profitPerHourCents)}/h de lucro`,
        detail: `Bruto de ${formatBRL(grossHour)}/h em ${formatNumber(summary.minutesWorked / 60, 1)} h de turno.`,
        sufficient: true,
      });
    }
  }

  // 7. Gasto por km
  {
    const q = 'Quanto gasto por quilômetro?';
    if (summary.km <= 0) out.push(insufficient('perkm', q, 'Informe o hodômetro nos turnos ou a distância das corridas.'));
    else {
      const fuelPerKm = summary.fuelCostCents / summary.km;
      const reservePerKm = summary.reserveCents / summary.km;
      out.push({
        id: 'perkm',
        question: q,
        answer: `${formatPerKm(fuelPerKm + reservePerKm)} por km`,
        detail: `Combustível ${formatPerKm(fuelPerKm)} + manutenção ${formatPerKm(reservePerKm)}. Consumo usado: ${formatNumber(analysis.kmPerLiterUsed, 1)} km/l ${analysis.kmPerLiterIsReal ? '(real)' : '(referência)'}.`,
        sufficient: true,
      });
    }
  }

  // 8. Lucro médio por corrida
  {
    const q = 'Qual o lucro médio por corrida?';
    if (!rides.length) out.push(insufficient('perride', q, 'Nenhuma corrida no período.'));
    else
      out.push({
        id: 'perride',
        question: q,
        answer: formatBRL(summary.avgProfitPerRideCents),
        detail: `Faturamento médio de ${formatBRL(summary.avgPerRideCents)} por corrida.`,
        sufficient: true,
      });
  }

  // 9. Evolução semanal
  {
    const q = 'Estou melhorando meu desempenho ao longo das semanas?';
    const weeks = weeklyTotals(summary.days).filter((w) => w.workedDays > 0);
    if (weeks.length < 2) out.push(insufficient('trend', q, 'São necessárias pelo menos 2 semanas com trabalho registrado.'));
    else {
      const hasHours = weeks.every((w) => w.minutes > 0);
      const metric = weeks.map((w) => (hasHours ? (w.profitCents / w.minutes) * 60 : w.profitCents / w.workedDays));
      const s = slope(metric);
      const mean = metric.reduce((a, b) => a + b, 0) / metric.length;
      const rel = mean !== 0 ? s / Math.abs(mean) : 0;
      const unit = hasHours ? 'lucro por hora' : 'lucro por dia trabalhado';
      const answer = rel > 0.03 ? 'Sim, está melhorando' : rel < -0.03 ? 'Não, o desempenho caiu' : 'Estável';
      out.push({
        id: 'trend',
        question: q,
        answer,
        detail: `${unit[0].toUpperCase() + unit.slice(1)} por semana: ${metric.map((m) => formatBRL(m)).join(' → ')}.`,
        sufficient: true,
      });
    }
  }

  return out;
}
