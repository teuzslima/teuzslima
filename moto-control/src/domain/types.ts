/**
 * Tipos de domínio do Moto Control.
 *
 * Convenções:
 * - Valores monetários são SEMPRE armazenados em centavos inteiros (`...Cents`).
 * - Datas são strings locais `yyyy-MM-dd` e horários `HH:mm`, para evitar
 *   problemas de fuso horário (a operação acontece toda no horário de Brasília/Bahia).
 * - Distâncias e hodômetros em km (número decimal).
 * - Volumes em litros (número decimal).
 */

export type RideType = 'urbana' | 'btn';
export type PaymentMethod = 'dinheiro' | 'pix' | 'outro';
export type ShiftType = 'manha' | 'noite' | 'madrugada' | 'personalizado';
export type FuelFillType = 'completo' | 'parcial';

export type MaintenanceCategory =
  | 'oleo'
  | 'pneus'
  | 'relacao'
  | 'freio'
  | 'revisao'
  | 'outra_manutencao';

export type OtherExpenseCategory =
  | 'alimentacao'
  | 'telefone'
  | 'documentacao'
  | 'lavagem'
  | 'multa'
  | 'outra';

export interface Ride {
  id: string;
  date: string; // yyyy-MM-dd (data real em que a corrida aconteceu)
  time: string; // HH:mm
  type: RideType;
  valueCents: number;
  /** Valor sugerido pela tabela no momento do registro (auditoria). */
  suggestedCents: number;
  km?: number | null; // distância da corrida, quando conhecida
  payment: PaymentMethod;
  /** Destino da tabela de preços (id) e nome gravado no momento do registro. */
  destinationId?: string | null;
  destinationName?: string | null;
  /** Corrida para a Guarita PA4 (acréscimo da tabela). */
  guarita?: boolean;
  shiftId?: string | null;
  notes?: string;
  createdAt: string; // ISO
  updatedAt: string; // ISO
}

export interface Shift {
  id: string;
  type: ShiftType;
  startDate: string; // yyyy-MM-dd
  startTime: string; // HH:mm
  endDate?: string | null;
  endTime?: string | null;
  odometerStart?: number | null;
  odometerEnd?: number | null;
  status: 'ativo' | 'encerrado';
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FuelRecord {
  id: string;
  date: string;
  time: string;
  totalCents: number; // valor pago
  liters: number;
  /** Preço por litro em centavos com 3 casas (ex.: 7,009 -> 700.9). Guardado como número decimal de centavos. */
  pricePerLiterCents: number;
  odometer?: number | null;
  fillType: FuelFillType;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Expense {
  id: string;
  kind: 'manutencao' | 'outra';
  category: MaintenanceCategory | OtherExpenseCategory;
  date: string;
  valueCents: number;
  odometer?: number | null;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Destination {
  id: string;
  name: string;
  /** Preço diurno da tabela (centavos). */
  priceCents: number;
}

export interface MaintenanceInterval {
  category: MaintenanceCategory;
  /** Intervalo em km entre manutenções desta categoria (0 = sem alerta). */
  everyKm: number;
}

export interface Settings {
  id: 'main';
  // Tarifas (centavos)
  urbanDayCents: number;
  btnDayCents: number;
  urbanNightCents: number;
  btnNightCents: number;
  /** Hora (0-23) a partir da qual a tarifa da madrugada termina. Ex.: 6 => 00:00 até 05:59. */
  nightTariffEndHour: number;
  defaultPayment: PaymentMethod;
  /** Tabela de preços por bairro/destino. */
  destinations: Destination[];
  /** Dobrar o valor da tabela na madrugada. */
  doubleTableAtNight: boolean;
  /** Acréscimo para corridas até a Guarita PA4 (centavos). */
  guaritaSurchargeCents: number;

  // Combustível
  referenceKmPerLiter: number;
  referenceFuelPriceCents: number; // por litro
  tankCapacityLiters: number;
  /** Litros no tanque quando o controle começou. */
  initialTankLiters: number;

  // Manutenção
  maintenanceReservePerKmCents: number; // ex.: 10 = R$ 0,10/km
  maintenanceIntervals: MaintenanceInterval[];

  // Operação e metas
  operationStart: string; // yyyy-MM-dd
  operationEnd: string; // yyyy-MM-dd
  goalTotalCents: number;
  goalDailyCents: number;
  goalWeeklyCents: number;
  goalMonthlyCents: number;
  /** Dias da semana planejados para trabalho (0=domingo..6=sábado). */
  plannedWeekdays: number[];

  // Backup
  lastBackupAt?: string | null;
  backupReminderDays: number;
}

export interface BackupFile {
  app: 'moto-control';
  schemaVersion: number;
  exportedAt: string;
  settings: Settings;
  rides: Ride[];
  shifts: Shift[];
  fuel: FuelRecord[];
  expenses: Expense[];
}
