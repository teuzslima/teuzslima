import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { MotoControlDB } from './db';
import { createRepository } from './repository';

let repo: ReturnType<typeof createRepository>;

beforeEach(async () => {
  const db = new MotoControlDB(`test-${Math.random()}`);
  repo = createRepository(db);
});

describe('Repositório (IndexedDB)', () => {
  it('impede dois turnos ativos', async () => {
    await repo.startShift({ type: 'noite', startDate: '2026-12-19', startTime: '20:00', odometerStart: 100 });
    await expect(
      repo.startShift({ type: 'noite', startDate: '2026-12-19', startTime: '21:00', odometerStart: 100 }),
    ).rejects.toThrow(/turno ativo/);
  });

  it('bloqueia hodômetro final inferior ao inicial ao encerrar', async () => {
    const s = await repo.startShift({ type: 'manha', startDate: '2026-12-18', startTime: '08:00', odometerStart: 1000 });
    await expect(repo.closeShift(s.id, { endDate: '2026-12-18', endTime: '13:00', odometerEnd: 990 })).rejects.toThrow(/inferior/);
    const closed = await repo.closeShift(s.id, { endDate: '2026-12-18', endTime: '13:00', odometerEnd: 1040 });
    expect(closed.status).toBe('encerrado');
  });

  it('valida corrida sem valor', async () => {
    await expect(
      repo.addRide({ date: '2026-12-18', time: '09:00', type: 'urbana', valueCents: 0, suggestedCents: 600, payment: 'pix' }),
    ).rejects.toThrow(/valor/);
  });

  it('backup e restauração preservam todos os dados', async () => {
    await repo.saveSettings({ goalTotalCents: 500000 });
    const s = await repo.startShift({ type: 'manha', startDate: '2026-12-18', startTime: '08:00', odometerStart: 1000 });
    await repo.addRide({ date: '2026-12-18', time: '09:00', type: 'urbana', valueCents: 600, suggestedCents: 600, payment: 'pix', shiftId: s.id });
    await repo.addFuel({ date: '2026-12-18', time: '07:00', totalCents: 2100, liters: 3, pricePerLiterCents: 700, fillType: 'parcial' });
    await repo.addExpense({ kind: 'manutencao', category: 'oleo', date: '2026-12-18', valueCents: 4500, odometer: 1000 });
    const backup = JSON.parse(JSON.stringify(await repo.exportBackup()));

    await repo.clearAllData();
    expect((await repo.exportBackup()).rides).toHaveLength(0);

    const counts = await repo.restoreBackup(backup);
    expect(counts).toEqual({ rides: 1, shifts: 1, fuel: 1, expenses: 1 });
    const after = await repo.exportBackup();
    expect(after.settings.goalTotalCents).toBe(500000);
    expect(after.rides[0].shiftId).toBe(s.id);
  });

  it('backup inválido não apaga os dados atuais', async () => {
    await repo.addRide({ date: '2026-12-18', time: '09:00', type: 'urbana', valueCents: 600, suggestedCents: 600, payment: 'pix' });
    await expect(repo.restoreBackup({ app: 'moto-control', rides: 'x' })).rejects.toThrow(/Backup inválido/);
    expect((await repo.exportBackup()).rides).toHaveLength(1);
  });

  it('excluir turno mantém as corridas (desvinculadas)', async () => {
    const s = await repo.startShift({ type: 'manha', startDate: '2026-12-18', startTime: '08:00' });
    const r = await repo.addRide({ date: '2026-12-18', time: '09:00', type: 'urbana', valueCents: 600, suggestedCents: 600, payment: 'pix', shiftId: s.id });
    await repo.deleteShift(s.id);
    const b = await repo.exportBackup();
    expect(b.shifts).toHaveLength(0);
    expect(b.rides.find((x) => x.id === r.id)?.shiftId).toBeNull();
  });
});

describe('Tabela de preços no banco', () => {
  it('backup antigo sem tabela recebe a tabela padrão; corrida guarda destino', async () => {
    const r = await repo.addRide({ date: '2026-12-18', time: '09:00', type: 'urbana', valueCents: 700, suggestedCents: 700, payment: 'pix', destinationId: 'centro', destinationName: 'Centro', guarita: false });
    expect(r.destinationName).toBe('Centro');
    const b = JSON.parse(JSON.stringify(await repo.exportBackup()));
    delete b.settings.destinations;
    delete b.settings.doubleTableAtNight;
    await repo.restoreBackup(b);
    const s = await repo.getSettings();
    expect(s.destinations.length).toBe(80);
    expect(s.doubleTableAtNight).toBe(true);
  });
  it('rejeita destino com preço zero', async () => {
    await expect(repo.saveSettings({ destinations: [{ id: 'x', name: 'X', priceCents: 0 }] })).rejects.toThrow(/maior que zero/);
  });
});
