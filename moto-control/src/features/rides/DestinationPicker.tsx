import { useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import type { Destination, Settings } from '../../domain/types';
import { searchDestinations } from '../../domain/destinations';
import { formatBRL } from '../../domain/money';
import { cx } from '../../components/ui';

/** Seletor de destino da tabela de preços com busca sem acentos e atalhos dos mais usados. */
export function DestinationPicker({
  settings,
  value,
  fallbackName,
  frequent,
  night,
  onChange,
}: {
  settings: Settings;
  value: string;
  fallbackName?: string | null;
  frequent: Destination[];
  night: boolean;
  onChange: (d: Destination | null) => void;
}) {
  const [term, setTerm] = useState('');
  const selected = settings.destinations.find((d) => d.id === value);
  const mult = night && settings.doubleTableAtNight ? 2 : 1;
  const results = searchDestinations(settings.destinations, term);

  if (value) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-income/40 bg-income-soft px-3.5 py-2.5">
        <MapPin size={18} className="shrink-0 text-income" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{selected?.name ?? fallbackName ?? 'Destino removido da tabela'}</p>
          <p className="text-xs text-ink-2">
            {selected ? `Tabela ${formatBRL(selected.priceCents)}${mult === 2 ? ' × 2 (madrugada)' : ''}` : 'Não está mais na tabela — usando tarifa por tipo'}
          </p>
        </div>
        <button type="button" onClick={() => onChange(null)} className="grid h-9 w-9 place-items-center rounded-lg text-ink-2 hover:bg-surface-3" aria-label="Remover destino">
          <X size={18} />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
        <input
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="Buscar bairro (ex.: centro, btn, prainha)"
          className="h-12 w-full rounded-xl border border-line bg-surface-2 pl-10 pr-3.5 text-ink outline-none placeholder:text-ink-3 focus:border-ink-2"
          aria-label="Buscar destino"
          autoComplete="off"
        />
      </div>
      {term.trim() ? (
        results.length ? (
          <div className="overflow-hidden rounded-xl border border-line">
            {results.map((d) => (
              <button
                type="button"
                key={d.id}
                onClick={() => {
                  onChange(d);
                  setTerm('');
                }}
                className="flex w-full items-center justify-between border-b border-line/60 bg-surface-2 px-3.5 py-3 text-left last:border-0 active:bg-surface-3"
              >
                <span className="font-medium">{d.name}</span>
                <span className="tabular text-sm font-semibold text-income">{formatBRL(d.priceCents * mult)}</span>
              </button>
            ))}
          </div>
        ) : (
          <p className="px-1 text-xs text-ink-3">Nenhum destino encontrado. Cadastre em Ajustes → Tabela de preços, ou registre sem destino.</p>
        )
      ) : (
        frequent.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {frequent.map((d) => (
              <button
                type="button"
                key={d.id}
                onClick={() => onChange(d)}
                className={cx('h-9 rounded-full border border-line bg-surface-2 px-3 text-sm font-medium text-ink-2 active:scale-95')}
              >
                {d.name} · <span className="tabular text-income">{formatBRL(d.priceCents * mult)}</span>
              </button>
            ))}
          </div>
        )
      )}
    </div>
  );
}

/** Destinos mais usados nas corridas registradas (ordem por frequência). */
export function frequentDestinations(rides: { destinationId?: string | null }[], settings: Settings, limit = 6): Destination[] {
  const count = new Map<string, number>();
  for (const r of rides) if (r.destinationId) count.set(r.destinationId, (count.get(r.destinationId) ?? 0) + 1);
  const byId = new Map(settings.destinations.map((d) => [d.id, d]));
  const used = [...count.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => byId.get(id)).filter((d): d is Destination => !!d);
  if (used.length >= limit) return used.slice(0, limit);
  // completa com destinos comuns da tabela
  for (const id of ['centro', 'btn-1', 'rodoviaria', 'vila-nobre', 'chesf', 'prainha-centro']) {
    const d = byId.get(id);
    if (d && !used.includes(d)) used.push(d);
    if (used.length >= limit) break;
  }
  return used;
}
