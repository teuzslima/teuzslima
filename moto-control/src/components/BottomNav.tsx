import { BarChart3, Fuel, Home, List, Settings } from 'lucide-react';
import { navigate, type Route } from '../lib/router';
import { cx } from './ui';

const ITEMS: { route: Route; label: string; icon: typeof Home }[] = [
  { route: 'inicio', label: 'Início', icon: Home },
  { route: 'corridas', label: 'Corridas', icon: List },
  { route: 'abastecimentos', label: 'Abastecer', icon: Fuel },
  { route: 'relatorios', label: 'Relatórios', icon: BarChart3 },
  { route: 'configuracoes', label: 'Ajustes', icon: Settings },
];

export function BottomNav({ current }: { current: Route }) {
  const active = current === 'turnos' || current === 'manutencao' ? 'inicio' : current;
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line/80 bg-bg/90 backdrop-blur-xl safe-bottom" aria-label="Navegação principal">
      <div className="mx-auto grid max-w-xl grid-cols-5">
        {ITEMS.map((it) => {
          const on = active === it.route;
          return (
            <button
              key={it.route}
              onClick={() => navigate(it.route)}
              aria-current={on ? 'page' : undefined}
              className={cx('flex flex-col items-center gap-1 pt-2.5 pb-2 text-[10.5px] font-medium transition', on ? 'text-brand' : 'text-ink-3')}
            >
              <span className={cx('grid h-7 w-12 place-items-center rounded-full transition', on && 'bg-brand-soft')}>
                <it.icon size={20} strokeWidth={on ? 2.4 : 2} />
              </span>
              {it.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
