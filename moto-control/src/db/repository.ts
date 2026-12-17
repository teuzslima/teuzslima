import { db as defaultDb, type MotoControlDB } from './db';
import type { BackupFile, Expense, FuelRecord, Ride, Settings, Shift } from '../domain/types';
import { DEFAULT_SETTINGS } from '../domain/defaults';
import { backupSchema, expenseSchema, fuelSchema, rideSchema, settingsSchema, shiftSchema } from '../domain/schemas';
import { canStartShift, validateShiftClose } from '../domain/shifts';
import { newId } from '../lib/id';

export const SCHEMA_VERSION = 1;

type New<T> = Omit<T, 'id' | 'createdAt' | 'updatedAt'> & { id?: string };

function stamp<T extends object>(input: T, existing?: { createdAt: string }) {
  const now = new Date().toISOString();
  return { ...input, createdAt: existing?.createdAt ?? now, updatedAt: now };
}

function firstIssue(err: { issues: { message: string }[] }) {
  return err.issues[0]?.message ?? 'Dados inválidos';
}

export class ValidationError extends Error {}

function parseOrThrow<T>(schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false; error: { issues: { message: string }[] } } }, value: unknown): T {
  const r = schema.safeParse(value);
  if (!r.success) throw new ValidationError(firstIssue(r.error));
  return r.data;
}

export function createRepository(db: MotoControlDB = defaultDb) {
  return {
    /* ---------------- Configurações ---------------- */
    async getSettings(): Promise<Settings> {
      const s = await db.settings.get('main');
      return { ...DEFAULT_SETTINGS, ...(s ?? {}) };
    },
    async saveSettings(patch: Partial<Settings>): Promise<Settings> {
      const current = await this.getSettings();
      const next = parseOrThrow(settingsSchema, { ...current, ...patch, id: 'main' }) as Settings;
      await db.settings.put(next);
      return next;
    },

    /* ---------------- Corridas ---------------- */
    async addRide(input: New<Ride>): Promise<Ride> {
      const ride = parseOrThrow(rideSchema, stamp({ ...input, id: input.id ?? newId() })) as Ride;
      await db.rides.add(ride);
      return ride;
    },
    async updateRide(id: string, input: New<Ride>): Promise<Ride> {
      const existing = await db.rides.get(id);
      if (!existing) throw new ValidationError('Corrida não encontrada');
      const ride = parseOrThrow(rideSchema, stamp({ ...input, id }, existing)) as Ride;
      await db.rides.put(ride);
      return ride;
    },
    async deleteRide(id: string) {
      await db.rides.delete(id);
    },

    /* ---------------- Turnos ---------------- */
    async getActiveShift(): Promise<Shift | undefined> {
      return db.shifts.where('status').equals('ativo').first();
    },
    async startShift(input: Pick<Shift, 'type' | 'startDate' | 'startTime' | 'odometerStart' | 'notes'>): Promise<Shift> {
      return db.transaction('rw', db.shifts, async () => {
        const all = await db.shifts.toArray();
        const check = canStartShift(all);
        if (!check.ok) throw new ValidationError(check.reason);
        const shift = parseOrThrow(
          shiftSchema,
          stamp({ ...input, id: newId(), status: 'ativo', endDate: null, endTime: null, odometerEnd: null }),
        ) as Shift;
        await db.shifts.add(shift);
        return shift;
      });
    },
    async closeShift(id: string, input: { endDate: string; endTime: string; odometerEnd?: number | null; notes?: string }) {
      const shift = await db.shifts.get(id);
      if (!shift) throw new ValidationError('Turno não encontrado');
      if (shift.status !== 'ativo') throw new ValidationError('Este turno já foi encerrado');
      const errors = validateShiftClose(shift, input.endDate, input.endTime, input.odometerEnd);
      if (errors.length) throw new ValidationError(errors[0]);
      const next = parseOrThrow(shiftSchema, stamp({ ...shift, ...input, status: 'encerrado' }, shift)) as Shift;
      await db.shifts.put(next);
      return next;
    },
    async updateShift(id: string, input: Omit<Shift, 'id' | 'createdAt' | 'updatedAt'>) {
      return db.transaction('rw', db.shifts, async () => {
        const existing = await db.shifts.get(id);
        if (!existing) throw new ValidationError('Turno não encontrado');
        if (input.status === 'ativo') {
          const others = (await db.shifts.toArray()).filter((s) => s.id !== id);
          const check = canStartShift(others);
          if (!check.ok) throw new ValidationError(check.reason);
        }
        if (input.status === 'encerrado') {
          if (!input.endDate || !input.endTime) throw new ValidationError('Informe a data e hora de encerramento');
          const errors = validateShiftClose({ ...existing, ...input }, input.endDate, input.endTime, input.odometerEnd);
          if (errors.length) throw new ValidationError(errors[0]);
        }
        const next = parseOrThrow(shiftSchema, stamp({ ...input, id }, existing)) as Shift;
        await db.shifts.put(next);
        return next;
      });
    },
    /** Exclui o turno. As corridas vinculadas são mantidas e ficam sem turno. */
    async deleteShift(id: string) {
      await db.transaction('rw', db.shifts, db.rides, async () => {
        await db.rides.where('shiftId').equals(id).modify({ shiftId: null });
        await db.shifts.delete(id);
      });
    },

    /* ---------------- Abastecimentos ---------------- */
    async addFuel(input: New<FuelRecord>) {
      const rec = parseOrThrow(fuelSchema, stamp({ ...input, id: input.id ?? newId() })) as FuelRecord;
      await db.fuel.add(rec);
      return rec;
    },
    async updateFuel(id: string, input: New<FuelRecord>) {
      const existing = await db.fuel.get(id);
      if (!existing) throw new ValidationError('Abastecimento não encontrado');
      const rec = parseOrThrow(fuelSchema, stamp({ ...input, id }, existing)) as FuelRecord;
      await db.fuel.put(rec);
      return rec;
    },
    async deleteFuel(id: string) {
      await db.fuel.delete(id);
    },

    /* ---------------- Despesas / manutenção ---------------- */
    async addExpense(input: New<Expense>) {
      const rec = parseOrThrow(expenseSchema, stamp({ ...input, id: input.id ?? newId() })) as Expense;
      await db.expenses.add(rec);
      return rec;
    },
    async updateExpense(id: string, input: New<Expense>) {
      const existing = await db.expenses.get(id);
      if (!existing) throw new ValidationError('Despesa não encontrada');
      const rec = parseOrThrow(expenseSchema, stamp({ ...input, id }, existing)) as Expense;
      await db.expenses.put(rec);
      return rec;
    },
    async deleteExpense(id: string) {
      await db.expenses.delete(id);
    },

    /* ---------------- Backup ---------------- */
    async exportBackup(): Promise<BackupFile> {
      const [settings, rides, shifts, fuel, expenses] = await Promise.all([
        this.getSettings(),
        db.rides.toArray(),
        db.shifts.toArray(),
        db.fuel.toArray(),
        db.expenses.toArray(),
      ]);
      return {
        app: 'moto-control',
        schemaVersion: SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        settings,
        rides,
        shifts,
        fuel,
        expenses,
      };
    },
    async markBackupDone() {
      const s = await this.getSettings();
      await db.settings.put({ ...s, lastBackupAt: new Date().toISOString() });
    },
    /** Valida o arquivo inteiro ANTES de apagar qualquer dado; substitui tudo em uma transação. */
    async restoreBackup(raw: unknown) {
      const obj = (raw ?? {}) as Record<string, unknown>;
      const candidate = { ...obj, settings: { ...DEFAULT_SETTINGS, ...((obj.settings as object) ?? {}), id: 'main' } };
      const r = backupSchema.safeParse(candidate);
      if (!r.success) {
        const issue = r.error.issues[0];
        throw new ValidationError(`Backup inválido: ${issue?.path.join('.')} — ${issue?.message}`);
      }
      const data = r.data as BackupFile;
      if (data.shifts.filter((s) => s.status === 'ativo').length > 1)
        throw new ValidationError('Backup inválido: mais de um turno ativo.');
      await db.transaction('rw', [db.rides, db.shifts, db.fuel, db.expenses, db.settings], async () => {
        await Promise.all([db.rides.clear(), db.shifts.clear(), db.fuel.clear(), db.expenses.clear(), db.settings.clear()]);
        await db.settings.put(data.settings);
        await db.rides.bulkAdd(data.rides);
        await db.shifts.bulkAdd(data.shifts);
        await db.fuel.bulkAdd(data.fuel);
        await db.expenses.bulkAdd(data.expenses);
      });
      return {
        rides: data.rides.length,
        shifts: data.shifts.length,
        fuel: data.fuel.length,
        expenses: data.expenses.length,
      };
    },
    async clearAllData() {
      await db.transaction('rw', [db.rides, db.shifts, db.fuel, db.expenses], async () => {
        await Promise.all([db.rides.clear(), db.shifts.clear(), db.fuel.clear(), db.expenses.clear()]);
      });
    },
  };
}

export const repo = createRepository();
export type Repository = ReturnType<typeof createRepository>;
