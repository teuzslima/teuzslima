import { DEFAULT_DESTINATIONS } from './destinations';
import type {
  MaintenanceCategory,
  OtherExpenseCategory,
  PaymentMethod,
  RideType,
  Settings,
  ShiftType,
} from './types';

export const DEFAULT_SETTINGS: Settings = {
  id: 'main',
  urbanDayCents: 600,
  btnDayCents: 1200,
  urbanNightCents: 1200,
  btnNightCents: 2400,
  nightTariffEndHour: 6,
  defaultPayment: 'dinheiro',
  destinations: DEFAULT_DESTINATIONS,
  doubleTableAtNight: true,
  guaritaSurchargeCents: 100,

  referenceKmPerLiter: 36,
  referenceFuelPriceCents: 700,
  tankCapacityLiters: 14,
  initialTankLiters: 0,

  maintenanceReservePerKmCents: 10,
  maintenanceIntervals: [
    { category: 'oleo', everyKm: 1000 },
    { category: 'relacao', everyKm: 15000 },
    { category: 'freio', everyKm: 8000 },
    { category: 'pneus', everyKm: 15000 },
    { category: 'revisao', everyKm: 5000 },
  ],

  operationStart: '2026-12-18',
  operationEnd: '2027-02-10',
  goalTotalCents: 300000,
  goalDailyCents: 8000,
  goalWeeklyCents: 40000,
  goalMonthlyCents: 160000,
  plannedWeekdays: [0, 1, 2, 3, 4, 5, 6],

  lastBackupAt: null,
  backupReminderDays: 3,
};

export const RIDE_TYPE_LABEL: Record<RideType, string> = {
  urbana: 'Urbana',
  btn: 'BTN / Longa',
};

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  dinheiro: 'Dinheiro',
  pix: 'Pix',
  outro: 'Outro',
};

export const SHIFT_TYPE_LABEL: Record<ShiftType, string> = {
  manha: 'Manhã',
  noite: 'Noite',
  madrugada: 'Madrugada',
  personalizado: 'Personalizado',
};

export const MAINTENANCE_LABEL: Record<MaintenanceCategory, string> = {
  oleo: 'Troca de óleo',
  pneus: 'Pneus',
  relacao: 'Relação (kit)',
  freio: 'Pastilhas de freio',
  revisao: 'Revisão',
  outra_manutencao: 'Outra manutenção',
};

export const OTHER_EXPENSE_LABEL: Record<OtherExpenseCategory, string> = {
  alimentacao: 'Alimentação',
  telefone: 'Celular / internet',
  documentacao: 'Documentação / taxas',
  lavagem: 'Lavagem',
  multa: 'Multa',
  outra: 'Outra despesa',
};

export const WEEKDAY_LABEL = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function expenseCategoryLabel(category: string): string {
  return (
    (MAINTENANCE_LABEL as Record<string, string>)[category] ??
    (OTHER_EXPENSE_LABEL as Record<string, string>)[category] ??
    category
  );
}
