import { z } from 'zod';

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida');
const timeStr = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Horário inválido');
const cents = z.number().int('Valor inválido').nonnegative('Valor não pode ser negativo');
const optKm = z.number().nonnegative('Não pode ser negativo').nullable().optional();
const iso = z.string();

export const rideSchema = z.object({
  id: z.string().min(1),
  date: dateStr,
  time: timeStr,
  type: z.enum(['urbana', 'btn']),
  valueCents: cents.refine((v) => v > 0, 'Informe o valor da corrida'),
  suggestedCents: cents,
  km: optKm,
  payment: z.enum(['dinheiro', 'pix', 'outro']),
  destinationId: z.string().nullable().optional(),
  destinationName: z.string().max(120).nullable().optional(),
  guarita: z.boolean().optional(),
  shiftId: z.string().nullable().optional(),
  notes: z.string().max(500).optional(),
  createdAt: iso,
  updatedAt: iso,
});

export const shiftSchema = z
  .object({
    id: z.string().min(1),
    type: z.enum(['manha', 'noite', 'madrugada', 'personalizado']),
    startDate: dateStr,
    startTime: timeStr,
    endDate: dateStr.nullable().optional(),
    endTime: timeStr.nullable().optional(),
    odometerStart: optKm,
    odometerEnd: optKm,
    status: z.enum(['ativo', 'encerrado']),
    notes: z.string().max(500).optional(),
    createdAt: iso,
    updatedAt: iso,
  })
  .refine(
    (s) => s.odometerStart == null || s.odometerEnd == null || s.odometerEnd >= s.odometerStart,
    { message: 'Hodômetro final inferior ao inicial', path: ['odometerEnd'] },
  );

export const fuelSchema = z.object({
  id: z.string().min(1),
  date: dateStr,
  time: timeStr,
  totalCents: cents.refine((v) => v > 0, 'Informe o valor pago'),
  liters: z.number().positive('Informe os litros'),
  pricePerLiterCents: z.number().positive('Informe o preço por litro'),
  odometer: optKm,
  fillType: z.enum(['completo', 'parcial']),
  notes: z.string().max(500).optional(),
  createdAt: iso,
  updatedAt: iso,
});

export const expenseSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['manutencao', 'outra']),
  category: z.enum([
    'oleo',
    'pneus',
    'relacao',
    'freio',
    'revisao',
    'outra_manutencao',
    'alimentacao',
    'telefone',
    'documentacao',
    'lavagem',
    'multa',
    'outra',
  ]),
  date: dateStr,
  valueCents: cents.refine((v) => v > 0, 'Informe o valor'),
  odometer: optKm,
  description: z.string().max(500).optional(),
  createdAt: iso,
  updatedAt: iso,
});

export const settingsSchema = z.object({
  id: z.literal('main'),
  urbanDayCents: cents,
  btnDayCents: cents,
  urbanNightCents: cents,
  btnNightCents: cents,
  nightTariffEndHour: z.number().int().min(0).max(23),
  defaultPayment: z.enum(['dinheiro', 'pix', 'outro']),
  destinations: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string().trim().min(1, 'Destino sem nome').max(120),
      priceCents: z.number().int().positive('Preço do destino deve ser maior que zero'),
    }),
  ),
  doubleTableAtNight: z.boolean(),
  guaritaSurchargeCents: z.number().int().nonnegative(),
  referenceKmPerLiter: z.number().positive(),
  referenceFuelPriceCents: z.number().positive(),
  tankCapacityLiters: z.number().nonnegative(),
  initialTankLiters: z.number().nonnegative(),
  maintenanceReservePerKmCents: z.number().nonnegative(),
  maintenanceIntervals: z.array(
    z.object({
      category: z.enum(['oleo', 'pneus', 'relacao', 'freio', 'revisao', 'outra_manutencao']),
      everyKm: z.number().nonnegative(),
    }),
  ),
  operationStart: dateStr,
  operationEnd: dateStr,
  goalTotalCents: cents,
  goalDailyCents: cents,
  goalWeeklyCents: cents,
  goalMonthlyCents: cents,
  plannedWeekdays: z.array(z.number().int().min(0).max(6)),
  lastBackupAt: z.string().nullable().optional(),
  backupReminderDays: z.number().int().min(1),
});

export const backupSchema = z.object({
  app: z.literal('moto-control'),
  schemaVersion: z.number().int(),
  exportedAt: z.string(),
  settings: settingsSchema,
  rides: z.array(rideSchema),
  shifts: z.array(shiftSchema),
  fuel: z.array(fuelSchema),
  expenses: z.array(expenseSchema),
});
