import { lazy, Suspense, useEffect } from 'react';
import { Plus } from 'lucide-react';
import { useRoute } from './lib/router';
import { ActionsProvider, DataProvider, useActions, useData } from './features/actions';
import { FeedbackProvider } from './components/ui';
import { BottomNav } from './components/BottomNav';
import { HomePage } from './features/dashboard/HomePage';
import { RidesPage } from './features/rides/RidesPage';
import { FuelPage } from './features/fuel/FuelPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { ShiftsPage } from './features/shifts/ShiftsPage';
import { MaintenancePage } from './features/expenses/MaintenancePage';
import { requestPersistentStorage } from './db/db';
import { UpdatePrompt } from './components/UpdatePrompt';

const ReportsPage = lazy(() => import('./features/reports/ReportsPage').then((m) => ({ default: m.ReportsPage })));

function Shell() {
  const { route } = useRoute();
  const d = useData();
  const a = useActions();

  if (d.loading) {
    return (
      <div className="grid min-h-dvh place-items-center text-ink-3">
        <p className="animate-pulse text-sm">Carregando dados…</p>
      </div>
    );
  }

  const showFab = route === 'inicio' || route === 'corridas' || route === 'turnos';
  return (
    <>
      <main key={route}>
        {route === 'inicio' && <HomePage />}
        {route === 'corridas' && <RidesPage />}
        {route === 'abastecimentos' && <FuelPage />}
        {route === 'relatorios' && (
          <Suspense fallback={<p className="p-8 text-center text-sm text-ink-3">Carregando relatórios…</p>}>
            <ReportsPage />
          </Suspense>
        )}
        {route === 'configuracoes' && <SettingsPage />}
        {route === 'turnos' && <ShiftsPage />}
        {route === 'manutencao' && <MaintenancePage />}
      </main>
      {showFab && (
        <button
          onClick={() => a.openRide()}
          aria-label="Nova corrida"
          className="fixed right-4 z-40 grid h-15 w-15 place-items-center rounded-2xl bg-income text-[#03160a] shadow-xl shadow-income/20 transition active:scale-90"
          style={{ bottom: 'calc(env(safe-area-inset-bottom) + 84px)', width: 60, height: 60 }}
        >
          <Plus size={28} strokeWidth={2.6} />
        </button>
      )}
      <BottomNav current={route} />
      <UpdatePrompt />
    </>
  );
}

export default function App() {
  useEffect(() => {
    void requestPersistentStorage();
  }, []);
  return (
    <FeedbackProvider>
      <DataProvider>
        <ActionsProvider>
          <Shell />
        </ActionsProvider>
      </DataProvider>
    </FeedbackProvider>
  );
}
