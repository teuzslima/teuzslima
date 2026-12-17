import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useAppData } from '../hooks/useAppData';
import { repo, ValidationError } from '../db/repository';
import type { Destination, Expense, FuelRecord, Ride, RideType, Shift } from '../domain/types';
import { typeForDestination } from '../domain/destinations';
import { frequentDestinations } from './rides/DestinationPicker';
import { Sheet, useFeedback } from '../components/ui';
import { RideForm } from './rides/RideForm';
import { FuelForm } from './fuel/FuelForm';
import { CloseShiftForm, EditShiftForm, ShiftSummary, StartShiftForm } from './shifts/ShiftForms';
import { ExpenseForm } from './expenses/ExpenseForm';
import { suggestedFare } from '../domain/tariffs';
import { nowTime, todayISO } from '../domain/dates';
import { formatBRL } from '../domain/money';
import { lastKnownOdometer } from '../domain/shifts';
import { RIDE_TYPE_LABEL } from '../domain/defaults';

type AppData = ReturnType<typeof useAppData>;
const DataCtx = createContext<AppData | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const data = useAppData();
  return <DataCtx.Provider value={data}>{children}</DataCtx.Provider>;
}
export function useData() {
  const c = useContext(DataCtx);
  if (!c) throw new Error('DataProvider ausente');
  return c;
}

type SheetState =
  | { kind: 'ride'; ride: Ride | null }
  | { kind: 'fuel'; record: FuelRecord | null }
  | { kind: 'startShift' }
  | { kind: 'closeShift'; shift: Shift }
  | { kind: 'editShift'; shift: Shift }
  | { kind: 'shiftSummary'; shiftId: string; justClosed?: boolean }
  | { kind: 'expense'; expense: Expense | null; defaultKind: Expense['kind'] }
  | null;

interface Actions {
  openRide: (ride?: Ride | null) => void;
  quickRide: (type: RideType) => Promise<void>;
  /** Registra corrida com 1 toque para um destino da tabela. */
  quickDestination: (d: Destination) => Promise<void>;
  frequent: Destination[];
  openFuel: (rec?: FuelRecord | null) => void;
  startShift: () => void;
  closeShift: () => void;
  editShift: (s: Shift) => void;
  showShift: (id: string) => void;
  openExpense: (e?: Expense | null, kind?: Expense['kind']) => void;
  deleteRide: (r: Ride) => Promise<void>;
  deleteFuel: (f: FuelRecord) => Promise<void>;
  deleteExpense: (e: Expense) => Promise<void>;
  deleteShift: (s: Shift) => Promise<void>;
}

const ActionsCtx = createContext<Actions | null>(null);

export function useActions() {
  const c = useContext(ActionsCtx);
  if (!c) throw new Error('ActionsProvider ausente');
  return c;
}

export function ActionsProvider({ children }: { children: ReactNode }) {
  const d = useData();
  const { toast, confirm } = useFeedback();
  const [sheet, setSheet] = useState<SheetState>(null);
  const close = useCallback(() => setSheet(null), []);

  const run = useCallback(
    async (fn: () => Promise<unknown>, success?: string) => {
      try {
        await fn();
        if (success) toast(success);
        return true;
      } catch (e) {
        toast(e instanceof ValidationError ? e.message : `Erro ao salvar: ${(e as Error).message}`, 'error');
        return false;
      }
    },
    [toast],
  );

  const odometerHint = useMemo(() => lastKnownOdometer(d.shifts, d.fuel), [d.shifts, d.fuel]);
  const lastPrice = useMemo(() => {
    const sorted = [...d.fuel].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    return sorted[0]?.pricePerLiterCents ?? d.settings.referenceFuelPriceCents;
  }, [d.fuel, d.settings.referenceFuelPriceCents]);

  const frequent = useMemo(() => frequentDestinations(d.rides, d.settings), [d.rides, d.settings]);

  const addQuick = useCallback(
    async (type: RideType, dest: Destination | null) => {
      const time = nowTime();
      const fare = suggestedFare(type, time, d.settings, { destinationId: dest?.id ?? null });
      let created: Ride | null = null;
      const ok = await run(async () => {
        created = await repo.addRide({
          date: todayISO(),
          time,
          type,
          valueCents: fare,
          suggestedCents: fare,
          payment: d.settings.defaultPayment,
          shiftId: d.activeShift?.id ?? null,
          km: null,
          destinationId: dest?.id ?? null,
          destinationName: dest?.name ?? null,
          guarita: false,
        });
      });
      if (ok && created) {
        const r: Ride = created;
        toast(`${dest ? dest.name : RIDE_TYPE_LABEL[type]} ${formatBRL(fare)} registrada`, 'success', {
          label: 'Desfazer',
          onClick: () => {
            void repo.deleteRide(r.id).then(() => toast('Corrida removida', 'info'));
          },
        });
      }
    },
    [d.settings, d.activeShift, run, toast],
  );

  const actions: Actions = useMemo(
    () => ({
      frequent,
      quickDestination: (dest) => addQuick(typeForDestination(dest.name) ?? 'urbana', dest),
      openRide: (ride = null) => setSheet({ kind: 'ride', ride }),
      quickRide: (type) => addQuick(type, null),
      openFuel: (record = null) => setSheet({ kind: 'fuel', record }),
      startShift: () => {
        if (d.activeShift) {
          toast('Já existe um turno ativo. Encerre-o antes de iniciar outro.', 'error');
          return;
        }
        setSheet({ kind: 'startShift' });
      },
      closeShift: () => {
        if (!d.activeShift) {
          toast('Nenhum turno ativo para encerrar.', 'info');
          return;
        }
        setSheet({ kind: 'closeShift', shift: d.activeShift });
      },
      editShift: (shift) => setSheet({ kind: 'editShift', shift }),
      showShift: (shiftId) => setSheet({ kind: 'shiftSummary', shiftId }),
      openExpense: (expense = null, defaultKind = 'manutencao') => setSheet({ kind: 'expense', expense, defaultKind }),
      deleteRide: async (r) => {
        if (await confirm({ title: 'Excluir corrida?', text: `${RIDE_TYPE_LABEL[r.type]} de ${formatBRL(r.valueCents)} às ${r.time}. Esta ação não pode ser desfeita.`, confirmLabel: 'Excluir', danger: true }))
          await run(() => repo.deleteRide(r.id), 'Corrida excluída');
      },
      deleteFuel: async (f) => {
        if (await confirm({ title: 'Excluir abastecimento?', text: `${formatBRL(f.totalCents)} em ${f.date.split('-').reverse().join('/')}. Esta ação não pode ser desfeita.`, confirmLabel: 'Excluir', danger: true }))
          await run(() => repo.deleteFuel(f.id), 'Abastecimento excluído');
      },
      deleteExpense: async (e) => {
        if (await confirm({ title: 'Excluir despesa?', text: `${formatBRL(e.valueCents)}. Esta ação não pode ser desfeita.`, confirmLabel: 'Excluir', danger: true }))
          await run(() => repo.deleteExpense(e.id), 'Despesa excluída');
      },
      deleteShift: async (s) => {
        if (
          await confirm({
            title: 'Excluir turno?',
            text: 'As corridas deste turno NÃO serão apagadas: elas ficarão sem turno. Esta ação não pode ser desfeita.',
            confirmLabel: 'Excluir turno',
            danger: true,
          })
        ) {
          if (await run(() => repo.deleteShift(s.id), 'Turno excluído')) setSheet(null);
        }
      },
    }),
    [d.activeShift, toast, confirm, run, frequent, addQuick],
  );

  const summaryView = sheet?.kind === 'shiftSummary' ? d.analysis.shifts.find((s) => s.shift.id === sheet.shiftId) : undefined;

  return (
    <ActionsCtx.Provider value={actions}>
      {children}

      <Sheet open={sheet?.kind === 'ride'} onClose={close} title={sheet?.kind === 'ride' && sheet.ride ? 'Editar corrida' : 'Nova corrida'}>
        {sheet?.kind === 'ride' && (
          <RideForm
            ride={sheet.ride}
            settings={d.settings}
            shifts={d.shifts}
            activeShift={d.activeShift}
            frequent={frequent}
            onCancel={close}
            onSubmit={async (v) => {
              const ok = await run(
                () => (sheet.ride ? repo.updateRide(sheet.ride.id, v) : repo.addRide(v)),
                sheet.ride ? 'Corrida atualizada' : `Corrida de ${formatBRL(v.valueCents)} registrada`,
              );
              if (ok) close();
            }}
          />
        )}
      </Sheet>

      <Sheet open={sheet?.kind === 'fuel'} onClose={close} title={sheet?.kind === 'fuel' && sheet.record ? 'Editar abastecimento' : 'Abastecimento'}>
        {sheet?.kind === 'fuel' && (
          <FuelForm
            record={sheet.record}
            lastPriceCents={lastPrice}
            suggestedOdometer={odometerHint}
            onCancel={close}
            onSubmit={async (v) => {
              const ok = await run(
                () => (sheet.record ? repo.updateFuel(sheet.record.id, v) : repo.addFuel(v)),
                sheet.record ? 'Abastecimento atualizado' : 'Abastecimento registrado',
              );
              if (ok) close();
            }}
          />
        )}
      </Sheet>

      <Sheet open={sheet?.kind === 'startShift'} onClose={close} title="Iniciar turno">
        {sheet?.kind === 'startShift' && (
          <StartShiftForm
            suggestedOdometer={odometerHint}
            onCancel={close}
            onSubmit={async (v) => {
              if (await run(() => repo.startShift(v), 'Turno iniciado. Bom trabalho!')) close();
            }}
          />
        )}
      </Sheet>

      <Sheet open={sheet?.kind === 'closeShift'} onClose={close} title="Encerrar turno">
        {sheet?.kind === 'closeShift' && (
          <CloseShiftForm
            shift={sheet.shift}
            onCancel={close}
            onSubmit={async (v) => {
              const id = sheet.shift.id;
              if (await run(() => repo.closeShift(id, v))) setSheet({ kind: 'shiftSummary', shiftId: id, justClosed: true });
            }}
          />
        )}
      </Sheet>

      <Sheet open={sheet?.kind === 'editShift'} onClose={close} title="Editar turno">
        {sheet?.kind === 'editShift' && (
          <EditShiftForm
            shift={sheet.shift}
            onCancel={close}
            onSubmit={async (v) => {
              if (await run(() => repo.updateShift(sheet.shift.id, v), 'Turno atualizado')) close();
            }}
          />
        )}
      </Sheet>

      <Sheet
        open={sheet?.kind === 'shiftSummary'}
        onClose={close}
        title={sheet?.kind === 'shiftSummary' && sheet.justClosed ? 'Turno encerrado' : 'Resumo do turno'}
        footer={
          summaryView && (
            <div className="grid grid-cols-3 gap-2">
              <button className="h-11 rounded-xl border border-line text-sm font-semibold text-expense" onClick={() => actions.deleteShift(summaryView.shift)}>
                Excluir
              </button>
              <button className="h-11 rounded-xl border border-line text-sm font-semibold" onClick={() => setSheet({ kind: 'editShift', shift: summaryView.shift })}>
                Editar
              </button>
              <button className="h-11 rounded-xl bg-ink text-sm font-semibold text-bg" onClick={close}>
                OK
              </button>
            </div>
          )
        }
      >
        {summaryView ? <ShiftSummary view={summaryView} /> : <p className="text-ink-3">Turno não encontrado.</p>}
      </Sheet>

      <Sheet open={sheet?.kind === 'expense'} onClose={close} title={sheet?.kind === 'expense' && sheet.expense ? 'Editar despesa' : 'Nova despesa'}>
        {sheet?.kind === 'expense' && (
          <ExpenseForm
            expense={sheet.expense}
            defaultKind={sheet.defaultKind}
            onCancel={close}
            onSubmit={async (v) => {
              const ok = await run(
                () => (sheet.expense ? repo.updateExpense(sheet.expense.id, v) : repo.addExpense(v)),
                sheet.expense ? 'Despesa atualizada' : 'Despesa registrada',
              );
              if (ok) close();
            }}
          />
        )}
      </Sheet>
    </ActionsCtx.Provider>
  );
}
