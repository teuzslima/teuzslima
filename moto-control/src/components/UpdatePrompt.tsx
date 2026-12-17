import { useRegisterSW } from 'virtual:pwa-register/react';
import { RefreshCw } from 'lucide-react';
import { Button } from './ui';

/** Registra o Service Worker (cache offline) e avisa quando há nova versão. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (reg) setInterval(() => void reg.update(), 60 * 60 * 1000);
    },
  });
  if (!needRefresh) return null;
  return (
    <div className="fixed inset-x-4 z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-line bg-surface-2 p-3 shadow-2xl animate-rise" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 90px)' }}>
      <RefreshCw size={18} className="text-info" />
      <p className="flex-1 text-sm">Nova versão disponível.</p>
      <Button size="sm" variant="ghost" onClick={() => setNeedRefresh(false)}>Depois</Button>
      <Button size="sm" onClick={() => updateServiceWorker(true)}>Atualizar</Button>
    </div>
  );
}
