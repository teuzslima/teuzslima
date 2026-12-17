import type { Analysis } from './finance';
import type { Settings } from './types';
import { addDaysISO, daysBetweenInclusive, eachDay, weekdayOf, weekStartISO } from './dates';

export interface GoalProgress {
  label: string;
  targetCents: number;
  achievedCents: number;
  ratio: number;
  missingCents: number;
}

export interface Scenario {
  key: 'conservador' | 'realista' | 'otimista';
  label: string;
  totalCents: number;
  remainderCents: number;
  explanation: string;
}

export interface ProjectionResult {
  status: 'antes_do_inicio' | 'em_andamento' | 'encerrada';
  achievedCents: number;
  goalCents: number;
  ratio: number;
  missingCents: number;
  totalDays: number;
  elapsedDays: number;
  remainingDays: number;
  workedDays: number;
  plannedRemainingWorkDays: number;
  neededPerDayCents: number | null;
  neededPerPlannedWorkDayCents: number | null;
  avgPerCalendarDayCents: number | null;
  avgPerWorkedDayCents: number | null;
  sufficient: boolean;
  insufficientReason?: string;
  scenarios: Scenario[];
  periodGoals: GoalProgress[];
}

const MIN_WORKED_DAYS = 3;

function progress(label: string, target: number, achieved: number): GoalProgress {
  return {
    label,
    targetCents: target,
    achievedCents: achieved,
    ratio: target > 0 ? achieved / target : 0,
    missingCents: Math.max(0, target - achieved),
  };
}

/**
 * Projeções baseadas SOMENTE no histórico real.
 * - Dias sem trabalho contam como zero (não como falha de registro).
 * - Realista: média histórica por dia da semana (inclui zeros) aplicada aos dias restantes.
 * - Conservador: pior janela de 7 dias consecutivos do histórico (ou 70% do realista com < 7 dias).
 * - Otimista: melhor janela de 7 dias (ou 120% do realista com < 7 dias).
 * Base: lucro operacional (bruto − combustível consumido − reserva de manutenção).
 */
export function computeProjection(analysis: Analysis, settings: Settings, today: string): ProjectionResult {
  const start = settings.operationStart;
  const end = settings.operationEnd;
  const totalDays = Math.max(1, daysBetweenInclusive(start, end));
  const profitByDay = new Map<string, number>();
  const worked = new Set<string>();
  for (const d of analysis.days.values()) {
    if (d.date < start || d.date > end) continue;
    profitByDay.set(d.date, d.profitCents);
    if (d.rides > 0) worked.add(d.date);
  }

  const lastElapsed = today > end ? end : today;
  const elapsedList = today < start ? [] : eachDay(start, lastElapsed);
  const elapsedDays = elapsedList.length;
  const remainingList = today >= end ? [] : eachDay(today < start ? start : addDaysISO(today, 1), end);
  const remainingDays = remainingList.length;

  const achieved = elapsedList.reduce((a, d) => a + (profitByDay.get(d) ?? 0), 0);
  const goal = settings.goalTotalCents;
  const missing = Math.max(0, goal - achieved);
  const plannedRemaining = remainingList.filter((d) => settings.plannedWeekdays.includes(weekdayOf(d))).length;

  // Metas por período (dia, semana, mês) relativas a hoje
  const weekStart = weekStartISO(today);
  const monthPrefix = today.slice(0, 7);
  let dayAch = 0;
  let weekAch = 0;
  let monthAch = 0;
  for (const [date, p] of profitByDay) {
    if (date === today) dayAch += p;
    if (date >= weekStart && date <= today) weekAch += p;
    if (date.startsWith(monthPrefix) && date <= today) monthAch += p;
  }
  const periodGoals = [
    progress('Hoje', settings.goalDailyCents, dayAch),
    progress('Esta semana', settings.goalWeeklyCents, weekAch),
    progress('Este mês', settings.goalMonthlyCents, monthAch),
  ];

  const status: ProjectionResult['status'] = today < start ? 'antes_do_inicio' : today > end ? 'encerrada' : 'em_andamento';
  const base = {
    status,
    achievedCents: achieved,
    goalCents: goal,
    ratio: goal > 0 ? achieved / goal : 0,
    missingCents: missing,
    totalDays,
    elapsedDays,
    remainingDays,
    workedDays: worked.size,
    plannedRemainingWorkDays: plannedRemaining,
    neededPerDayCents: remainingDays > 0 ? missing / remainingDays : null,
    neededPerPlannedWorkDayCents: plannedRemaining > 0 ? missing / plannedRemaining : null,
    avgPerCalendarDayCents: elapsedDays > 0 ? achieved / elapsedDays : null,
    avgPerWorkedDayCents: worked.size > 0 ? achieved / worked.size : null,
    periodGoals,
  };

  if (worked.size < MIN_WORKED_DAYS) {
    return {
      ...base,
      sufficient: false,
      insufficientReason: `As projeções usam seu histórico real e precisam de pelo menos ${MIN_WORKED_DAYS} dias trabalhados (há ${worked.size}).`,
      scenarios: [],
    };
  }

  // Média por dia da semana, contando dias sem trabalho como zero
  const sum = Array(7).fill(0);
  const occ = Array(7).fill(0);
  for (const d of elapsedList) {
    const w = weekdayOf(d);
    sum[w] += profitByDay.get(d) ?? 0;
    occ[w]++;
  }
  const overallAvg = achieved / elapsedDays;
  const realisticRemainder = remainingList.reduce((a, d) => {
    const w = weekdayOf(d);
    return a + (occ[w] ? sum[w] / occ[w] : overallAvg);
  }, 0);

  let conservativeRemainder: number;
  let optimisticRemainder: number;
  let consExpl: string;
  let optExpl: string;
  if (elapsedDays >= 7) {
    const windows: number[] = [];
    for (let i = 0; i + 7 <= elapsedList.length; i++) {
      windows.push(elapsedList.slice(i, i + 7).reduce((a, d) => a + (profitByDay.get(d) ?? 0), 0) / 7);
    }
    const minW = Math.min(...windows);
    const maxW = Math.max(...windows);
    conservativeRemainder = Math.min(realisticRemainder, Math.max(0, minW) * remainingDays);
    optimisticRemainder = Math.max(realisticRemainder, maxW * remainingDays);
    consExpl = 'Repete o ritmo da sua pior semana registrada.';
    optExpl = 'Repete o ritmo da sua melhor semana registrada.';
  } else {
    conservativeRemainder = realisticRemainder * 0.7;
    optimisticRemainder = realisticRemainder * 1.2;
    consExpl = '70% do cenário realista (menos de 7 dias de histórico).';
    optExpl = '120% do cenário realista (menos de 7 dias de histórico).';
  }

  return {
    ...base,
    sufficient: true,
    scenarios: [
      { key: 'conservador', label: 'Conservador', remainderCents: conservativeRemainder, totalCents: achieved + conservativeRemainder, explanation: consExpl },
      {
        key: 'realista',
        label: 'Realista',
        remainderCents: realisticRemainder,
        totalCents: achieved + realisticRemainder,
        explanation: 'Média real de cada dia da semana (dias de folga contam como zero).',
      },
      { key: 'otimista', label: 'Otimista', remainderCents: optimisticRemainder, totalCents: achieved + optimisticRemainder, explanation: optExpl },
    ],
  };
}
