import { Moon, Trash2 } from 'lucide-react';
import type { RideView } from '../../domain/finance';
import { formatBRL, formatKm } from '../../domain/money';
import { formatDateBR } from '../../domain/dates';
import { PAYMENT_LABEL, RIDE_TYPE_LABEL } from '../../domain/defaults';
import { useActions } from '../actions';
import { Badge, IconButton } from '../../components/ui';

export function RideItem({ ride, showDate = true }: { ride: RideView; showDate?: boolean }) {
  const a = useActions();
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => a.openRide(ride)} aria-label="Editar corrida">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[11px] font-bold ${ride.type === 'btn' ? 'bg-[#2d1a0c] text-series-2' : 'bg-[#0d2238] text-series-1'}`}>
          {ride.type === 'btn' ? 'BTN' : 'URB'}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 items-center gap-1.5 text-[15px] font-medium">
            <span className="truncate">{ride.destinationName ?? RIDE_TYPE_LABEL[ride.type]}</span>
            {ride.guarita && <Badge tone="info">guarita</Badge>}
            {ride.period === 'madrugada' && <Moon size={13} className="text-warn" aria-label="madrugada" />}
            {ride.valueCents !== ride.suggestedCents && <Badge tone="warn">manual</Badge>}
          </p>
          <p className="truncate text-xs text-ink-3">
            {showDate && `${formatDateBR(ride.date).slice(0, 5)} · `}
            {ride.time} · {PAYMENT_LABEL[ride.payment]}
            {ride.km ? ` · ${formatKm(ride.km)}` : ''}
            {ride.notes ? ` · ${ride.notes}` : ''}
          </p>
        </div>
        <span className="text-[15px] font-semibold tabular text-income">{formatBRL(ride.valueCents)}</span>
      </button>
      <IconButton icon={Trash2} label="Excluir corrida" className="h-9 w-9 text-ink-3" onClick={() => a.deleteRide(ride)} />
    </div>
  );
}
