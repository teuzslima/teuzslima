import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from './defaults';
import { suggestedFare, tariffPeriod } from './tariffs';
import {
  analyze,
  fuelCostForKm,
  maintenanceReserveCents,
  operationalProfitCents,
  reserveBalance,
  summarize,
  theoreticalCostPerKmCents,
  type DataSet,
} from './finance';
import { completeFuelFields, computeConsumption, computeFuelLedger } from './fuel';
import { shiftDurationMinutes, shiftKm, canStartShift, validateShiftClose } from './shifts';
import { parseBRLToCents, formatBRL } from './money';
import { computeProjection } from './projections';
import type { Expense, FuelRecord, Ride, Shift } from './types';

const S = DEFAULT_SETTINGS;
const ts = '2026-12-18T00:00:00.000Z';

function ride(p: Partial<Ride> & Pick<Ride, 'date' | 'time'>): Ride {
  return {
    id: p.id ?? Math.random().toString(36).slice(2),
    type: 'urbana',
    valueCents: 600,
    suggestedCents: 600,
    payment: 'dinheiro',
    createdAt: ts,
    updatedAt: ts,
    ...p,
  };
}

function shift(p: Partial<Shift> & Pick<Shift, 'id' | 'startDate' | 'startTime'>): Shift {
  return { type: 'noite', status: 'encerrado', createdAt: ts, updatedAt: ts, ...p };
}

function fuel(p: Partial<FuelRecord> & Pick<FuelRecord, 'id' | 'date' | 'liters'>): FuelRecord {
  const price = p.pricePerLiterCents ?? 700;
  return {
    time: '12:00',
    totalCents: Math.round(p.liters * price),
    pricePerLiterCents: price,
    fillType: 'completo',
    createdAt: ts,
    updatedAt: ts,
    ...p,
  };
}

function dataset(p: Partial<DataSet>): DataSet {
  return { rides: [], shifts: [], fuel: [], expenses: [], settings: S, ...p };
}

describe('1. Tarifas antes e depois da meia-noite', () => {
  it('antes da meia-noite usa tarifa normal', () => {
    expect(tariffPeriod('23:59', S)).toBe('normal');
    expect(suggestedFare('urbana', '23:59', S)).toBe(600);
    expect(suggestedFare('btn', '20:00', S)).toBe(1200);
  });
  it('a partir de 00:00 aplica tarifa dobrada', () => {
    expect(tariffPeriod('00:00', S)).toBe('madrugada');
    expect(suggestedFare('urbana', '00:00', S)).toBe(1200);
    expect(suggestedFare('btn', '01:30', S)).toBe(2400);
  });
  it('a madrugada termina no horário configurado (06:00)', () => {
    expect(suggestedFare('urbana', '05:59', S)).toBe(1200);
    expect(suggestedFare('urbana', '06:00', S)).toBe(600);
    expect(suggestedFare('urbana', '08:00', S)).toBe(600);
  });
});

describe('2/3. Corridas urbana e BTN', () => {
  it('corrida urbana soma ao faturamento', () => {
    const a = analyze(dataset({ rides: [ride({ date: '2026-12-18', time: '09:00', valueCents: 600 })] }));
    const s = summarize(a, dataset({}), { start: null, end: null });
    expect(s.grossCents).toBe(600);
    expect(s.rideCount).toBe(1);
  });
  it('corrida BTN de madrugada vale R$ 24 e valor manual é respeitado', () => {
    const rides = [
      ride({ date: '2026-12-19', time: '00:30', type: 'btn', valueCents: suggestedFare('btn', '00:30', S) }),
      ride({ date: '2026-12-19', time: '09:00', type: 'btn', valueCents: 1500, suggestedCents: 1200 }),
    ];
    const a = analyze(dataset({ rides }));
    const s = summarize(a, dataset({}), { start: null, end: null });
    expect(s.grossCents).toBe(2400 + 1500);
  });
});

describe('4. Custo de combustível', () => {
  it('36 km/l a R$ 7,00 => R$ 0,194444/km', () => {
    expect(theoreticalCostPerKmCents(700, 36) / 100).toBeCloseTo(0.194444, 6);
    expect(fuelCostForKm(36, 700, 36)).toBeCloseTo(700, 6);
    expect(fuelCostForKm(100, 700, 36)).toBeCloseTo(1944.44, 2);
  });
  it('abastecer R$ 100 não vira R$ 100 de despesa: só o consumido é custo', () => {
    const fuelRecs = [fuel({ id: 'f1', date: '2026-12-18', time: '07:00', liters: 100 / 7, totalCents: 10000 })];
    const shifts = [shift({ id: 's1', startDate: '2026-12-18', startTime: '08:00', endDate: '2026-12-18', endTime: '13:00', odometerStart: 1000, odometerEnd: 1036 })];
    const a = analyze(dataset({ fuel: fuelRecs, shifts }));
    const sv = a.shifts[0];
    expect(sv.km).toBe(36);
    expect(sv.fuelCostCents).toBeCloseTo(700, 4); // 1 litro a R$ 7
    expect(a.tank.liters).toBeCloseTo(100 / 7 - 1, 6);
    expect(a.tank.valueCents).toBeCloseTo(9300, 4);
    const s = summarize(a, dataset({ fuel: fuelRecs }), { start: null, end: null });
    expect(s.fuelCostCents).toBeCloseTo(700, 4);
    expect(s.fuelPurchasedCents).toBe(10000);
  });
  it('custo médio ponderado no estoque do tanque', () => {
    const ledger = computeFuelLedger({
      fuel: [
        fuel({ id: 'a', date: '2026-12-18', time: '07:00', liters: 10, pricePerLiterCents: 700 }),
        fuel({ id: 'b', date: '2026-12-18', time: '07:10', liters: 10, pricePerLiterCents: 800 }),
      ],
      consumption: [{ id: 'x', at: Date.parse('2026-12-18T12:00:00') / 60000, km: 360 }],
      kmPerLiter: 36,
      initialTankLiters: 0,
      referencePriceCents: 700,
    });
    expect(ledger.byEvent.get('x')!.costCents).toBeCloseTo(7500, 4); // 10 L a R$ 7,50 médio
    expect(ledger.tankLiters).toBeCloseTo(10, 6);
  });
  it('consumo além do registrado gera déficit e usa último preço', () => {
    const ledger = computeFuelLedger({
      fuel: [],
      consumption: [{ id: 'x', at: 1, km: 72 }],
      kmPerLiter: 36,
      initialTankLiters: 0,
      referencePriceCents: 700,
    });
    expect(ledger.byEvent.get('x')!.costCents).toBeCloseTo(1400, 6);
    expect(ledger.deficitLiters).toBeCloseTo(2, 6);
  });
});

describe('5. Reserva de manutenção', () => {
  it('km × R$ 0,10', () => {
    expect(maintenanceReserveCents(100, 10)).toBe(1000);
    expect(maintenanceReserveCents(-5, 10)).toBe(0);
  });
  it('manutenção paga consome a provisão sem reduzir o lucro de novo', () => {
    const shifts = [shift({ id: 's1', startDate: '2026-12-18', startTime: '08:00', endDate: '2026-12-18', endTime: '13:00', odometerStart: 0, odometerEnd: 100 })];
    const rides = [ride({ date: '2026-12-18', time: '09:00', valueCents: 5000, shiftId: 's1' })];
    const expenses: Expense[] = [
      { id: 'e1', kind: 'manutencao', category: 'oleo', date: '2026-12-18', valueCents: 4000, createdAt: ts, updatedAt: ts },
    ];
    const ds = dataset({ shifts, rides, expenses });
    const a = analyze(ds);
    const s = summarize(a, ds, { start: null, end: null });
    // lucro = R$ 50 − R$ 19,44 (combustível) − 1000 (reserva); manutenção paga NÃO é descontada de novo
    expect(s.operationalProfitCents).toBeCloseTo(5000 - (100 / 36) * 700 - 1000, 6);
    expect(s.maintenancePaidCents).toBe(4000);
    const rb = reserveBalance(a, expenses);
    expect(rb.accumulatedCents).toBe(1000);
    expect(rb.balanceCents).toBe(-3000);
    // fluxo de caixa real considera o pagamento
    expect(s.cashFlowCents).toBe(5000 - 4000);
  });
});

describe('6. Cálculo de lucro', () => {
  it('lucro = bruto − combustível − reserva', () => {
    expect(operationalProfitCents(10000, 1944.44, 1000)).toBeCloseTo(7055.56, 2);
  });
  it('turno completo com hodômetro', () => {
    const shifts = [shift({ id: 's1', startDate: '2026-12-18', startTime: '08:00', endDate: '2026-12-18', endTime: '13:00', odometerStart: 5000, odometerEnd: 5072 })];
    const rides = Array.from({ length: 10 }, (_, i) => ride({ date: '2026-12-18', time: `${String(8 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`, shiftId: 's1' }));
    const ds = dataset({ shifts, rides });
    const a = analyze(ds);
    const sv = a.shifts[0];
    expect(sv.grossCents).toBe(6000);
    expect(sv.km).toBe(72);
    expect(sv.fuelCostCents).toBeCloseTo(1400, 6); // 2 L
    expect(sv.reserveCents).toBeCloseTo(720, 6);
    expect(sv.profitCents).toBeCloseTo(6000 - 1400 - 720, 6);
    expect(sv.durationMin).toBe(300);
    expect(sv.profitPerHourCents).toBeCloseTo((3880 / 300) * 60, 6);
  });
  it('não desconta combustível duas vezes (abastecimento não entra no lucro)', () => {
    const shifts = [shift({ id: 's1', startDate: '2026-12-18', startTime: '08:00', endDate: '2026-12-18', endTime: '13:00', odometerStart: 0, odometerEnd: 36 })];
    const rides = [ride({ date: '2026-12-18', time: '09:00', valueCents: 3000, shiftId: 's1' })];
    const f = [fuel({ id: 'f', date: '2026-12-18', time: '07:00', liters: 10 })];
    const ds = dataset({ shifts, rides, fuel: f });
    const s = summarize(analyze(ds), ds, { start: null, end: null });
    expect(s.operationalProfitCents).toBeCloseTo(3000 - 700 - 360, 6);
    expect(s.cashFlowCents).toBe(3000 - 7000);
  });
});

describe('7. Turno atravessando a meia-noite', () => {
  const sh = shift({ id: 'n1', startDate: '2026-12-19', startTime: '20:00', endDate: '2026-12-20', endTime: '01:30', odometerStart: 100, odometerEnd: 160 });
  const rides = [
    ride({ date: '2026-12-19', time: '22:00', shiftId: 'n1', valueCents: suggestedFare('urbana', '22:00', S) }),
    ride({ date: '2026-12-20', time: '00:40', shiftId: 'n1', valueCents: suggestedFare('urbana', '00:40', S) }),
    ride({ date: '2026-12-20', time: '01:10', shiftId: 'n1', type: 'btn', valueCents: suggestedFare('btn', '01:10', S) }),
  ];
  it('duração correta e tarifas por horário de cada corrida', () => {
    expect(shiftDurationMinutes(sh)).toBe(330);
    expect(rides.map((r) => r.valueCents)).toEqual([600, 1200, 2400]);
  });
  it('corridas após 00:00 continuam no mesmo turno e no dia operacional de início', () => {
    const ds = dataset({ shifts: [sh], rides });
    const a = analyze(ds);
    expect(a.shifts[0].rides).toHaveLength(3);
    expect(a.shifts[0].grossCents).toBe(4200);
    expect(a.days.get('2026-12-19')?.grossCents).toBe(4200);
    expect(a.days.has('2026-12-20')).toBe(false);
    expect(a.rides.filter((r) => r.period === 'madrugada')).toHaveLength(2);
  });
  it('encerramento antes do início é bloqueado', () => {
    expect(validateShiftClose(sh, '2026-12-19', '19:00', 160)).toContain('O horário de encerramento é anterior ao início do turno.');
  });
  it('não permite dois turnos ativos', () => {
    expect(canStartShift([{ ...sh, status: 'ativo' }]).ok).toBe(false);
    expect(canStartShift([sh]).ok).toBe(true);
  });
});

describe('8/9. Abastecimentos parcial e completo', () => {
  it('completo → completo calcula km/l', () => {
    const r = computeConsumption([
      fuel({ id: 'a', date: '2026-12-18', liters: 10, odometer: 1000 }),
      fuel({ id: 'b', date: '2026-12-20', liters: 10, odometer: 1360 }),
    ]);
    expect(r.intervals).toHaveLength(1);
    expect(r.averageKmPerLiter).toBeCloseTo(36, 6);
    expect(r.realCostPerKmCents! / 100).toBeCloseTo(0.194444, 5);
  });
  it('parcial entre completos é somado ao intervalo', () => {
    const r = computeConsumption([
      fuel({ id: 'a', date: '2026-12-18', liters: 12, odometer: 1000 }),
      fuel({ id: 'p', date: '2026-12-19', liters: 4, odometer: 1150, fillType: 'parcial' }),
      fuel({ id: 'b', date: '2026-12-20', liters: 6, odometer: 1350 }),
    ]);
    expect(r.intervals[0].liters).toBe(10);
    expect(r.intervals[0].partialsIncluded).toBe(1);
    expect(r.averageKmPerLiter).toBeCloseTo(35, 6);
  });
  it('somente parciais (ou um só completo) não geram média', () => {
    expect(
      computeConsumption([
        fuel({ id: 'a', date: '2026-12-18', liters: 5, odometer: 1000, fillType: 'parcial' }),
        fuel({ id: 'b', date: '2026-12-19', liters: 5, odometer: 1200, fillType: 'parcial' }),
      ]).averageKmPerLiter,
    ).toBeNull();
    expect(computeConsumption([fuel({ id: 'a', date: '2026-12-18', liters: 5, odometer: 1000 })]).averageKmPerLiter).toBeNull();
  });
  it('completo → parcial → (sem completo) não fecha intervalo', () => {
    const r = computeConsumption([
      fuel({ id: 'a', date: '2026-12-18', liters: 12, odometer: 1000 }),
      fuel({ id: 'p', date: '2026-12-19', liters: 4, odometer: 1150, fillType: 'parcial' }),
    ]);
    expect(r.averageKmPerLiter).toBeNull();
  });
  it('hodômetro menor no completo seguinte gera aviso e não gera média', () => {
    const r = computeConsumption([
      fuel({ id: 'a', date: '2026-12-18', liters: 12, odometer: 1000 }),
      fuel({ id: 'b', date: '2026-12-19', liters: 4, odometer: 900 }),
    ]);
    expect(r.averageKmPerLiter).toBeNull();
    expect(r.warnings).toHaveLength(1);
  });
  it('parciais entram no estoque e no financeiro', () => {
    const f = [
      fuel({ id: 'a', date: '2026-12-18', time: '07:00', liters: 5, fillType: 'parcial' }),
      fuel({ id: 'b', date: '2026-12-18', time: '07:30', liters: 5, fillType: 'parcial' }),
    ];
    const ds = dataset({ fuel: f });
    const a = analyze(ds);
    expect(a.tank.liters).toBeCloseTo(10, 6);
    expect(summarize(a, ds, { start: null, end: null }).fuelPurchasedCents).toBe(7000);
    expect(a.kmPerLiterIsReal).toBe(false);
  });
  it('completa campos do abastecimento', () => {
    expect(completeFuelFields({ totalCents: 10000, pricePerLiterCents: 700 })!.liters).toBeCloseTo(14.286, 3);
    expect(completeFuelFields({ totalCents: 5000, liters: 7 })!.pricePerLiterCents).toBeCloseTo(714.286, 3);
    expect(completeFuelFields({ liters: 2, pricePerLiterCents: 700 })!.totalCents).toBe(1400);
  });
});

describe('10. Prevenção de quilometragem duplicada', () => {
  const sh = shift({ id: 's1', startDate: '2026-12-18', startTime: '08:00', endDate: '2026-12-18', endTime: '13:00', odometerStart: 1000, odometerEnd: 1050 });
  const rides = [
    ride({ date: '2026-12-18', time: '09:00', shiftId: 's1', km: 8 }),
    ride({ date: '2026-12-18', time: '10:00', shiftId: 's1', km: 12 }),
  ];
  it('hodômetro do turno é a referência; km das corridas não são somados de novo', () => {
    const k = shiftKm(sh, rides);
    expect(k.km).toBe(50);
    expect(k.source).toBe('hodometro');
    expect(k.passengerKm).toBe(20);
    expect(k.deadheadKm).toBe(30);
    const ds = dataset({ shifts: [sh], rides });
    const s = summarize(analyze(ds), ds, { start: null, end: null });
    expect(s.km).toBe(50);
  });
  it('sem hodômetro usa a soma das corridas', () => {
    const k = shiftKm({ ...sh, odometerStart: null, odometerEnd: null }, rides);
    expect(k.km).toBe(20);
    expect(k.source).toBe('corridas');
  });
  it('hodômetro inconsistente gera alerta e cai para soma das corridas', () => {
    const k = shiftKm({ ...sh, odometerEnd: 900 }, rides);
    expect(k.km).toBe(20);
    expect(k.warnings[0]).toMatch(/menor que o inicial/);
  });
  it('corrida avulsa (sem turno) conta seus km uma única vez', () => {
    const avulsa = ride({ date: '2026-12-18', time: '15:00', km: 6 });
    const ds = dataset({ shifts: [sh], rides: [...rides, avulsa] });
    const s = summarize(analyze(ds), ds, { start: null, end: null });
    expect(s.km).toBe(56);
  });
});

describe('Projeções e utilidades', () => {
  it('dados insuficientes não geram projeção', () => {
    const ds = dataset({ rides: [ride({ date: '2026-12-18', time: '09:00' })] });
    const p = computeProjection(analyze(ds), S, '2026-12-19');
    expect(p.sufficient).toBe(false);
    expect(p.scenarios).toHaveLength(0);
    expect(p.achievedCents).toBe(600);
  });
  it('dias sem trabalho contam como zero na projeção realista', () => {
    // trabalha 3 dias de 7, R$ 70 cada => média por dia de calendário = R$ 30
    const rides = ['2026-12-18', '2026-12-20', '2026-12-22'].map((d) => ride({ date: d, time: '09:00', valueCents: 7000 }));
    const ds = dataset({ rides });
    const p = computeProjection(analyze(ds), S, '2026-12-24');
    expect(p.sufficient).toBe(true);
    expect(p.elapsedDays).toBe(7);
    expect(p.avgPerCalendarDayCents).toBeCloseTo(3000, 6);
    const real = p.scenarios.find((s) => s.key === 'realista')!;
    expect(real.totalCents).toBeGreaterThan(p.achievedCents);
    const [c, r, o] = p.scenarios.map((s) => s.totalCents);
    expect(c).toBeLessThanOrEqual(r);
    expect(r).toBeLessThanOrEqual(o);
  });
  it('formatação e parsing BRL', () => {
    expect(parseBRLToCents('12,50')).toBe(1250);
    expect(parseBRLToCents('1.234,56')).toBe(123456);
    expect(parseBRLToCents('7')).toBe(700);
    expect(Number.isNaN(parseBRLToCents('abc'))).toBe(true);
    expect(formatBRL(123456).replace(/\s/g, ' ')).toBe('R$ 1.234,56');
  });
});
