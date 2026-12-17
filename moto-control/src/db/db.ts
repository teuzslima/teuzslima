import Dexie, { type EntityTable } from 'dexie';
import type { Expense, FuelRecord, Ride, Settings, Shift } from '../domain/types';

export class MotoControlDB extends Dexie {
  rides!: EntityTable<Ride, 'id'>;
  shifts!: EntityTable<Shift, 'id'>;
  fuel!: EntityTable<FuelRecord, 'id'>;
  expenses!: EntityTable<Expense, 'id'>;
  settings!: EntityTable<Settings, 'id'>;

  constructor(name = 'moto-control') {
    super(name);
    this.version(1).stores({
      rides: 'id, date, shiftId, type, payment',
      shifts: 'id, startDate, status',
      fuel: 'id, date, fillType',
      expenses: 'id, date, kind, category',
      settings: 'id',
    });
  }
}

export const db = new MotoControlDB();

/** Solicita armazenamento persistente (evita que o navegador apague o IndexedDB). */
export async function requestPersistentStorage(): Promise<boolean | null> {
  try {
    if (navigator.storage?.persist) {
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    }
  } catch {
    /* ignore */
  }
  return null;
}
