import { useEffect, useMemo, useState } from 'react';
import { Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import type { Destination, Settings } from '../../domain/types';
import { DEFAULT_DESTINATIONS, newDestinationId, normalizeSearch } from '../../domain/destinations';
import { centsToInput, formatBRL, parseBRLToCents } from '../../domain/money';
import { repo, ValidationError } from '../../db/repository';
import { Button, Card, IconButton, Input, cx, useFeedback } from '../../components/ui';

interface Row {
  id: string;
  name: string;
  price: string;
}

const toRows = (list: Destination[]): Row[] => list.map((d) => ({ id: d.id, name: d.name, price: centsToInput(d.priceCents) }));

/** Editor da tabela de preços por bairro (salva nas configurações e entra no backup). */
export function DestinationTableEditor({ settings }: { settings: Settings }) {
  const { toast, confirm } = useFeedback();
  const [rows, setRows] = useState<Row[]>(() => toRows(settings.destinations));
  const [double, setDouble] = useState(settings.doubleTableAtNight);
  const [guarita, setGuarita] = useState(centsToInput(settings.guaritaSurchargeCents));
  const [q, setQ] = useState('');
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setRows(toRows(settings.destinations));
    setDouble(settings.doubleTableAtNight);
    setGuarita(centsToInput(settings.guaritaSurchargeCents));
    setDirty(false);
  }, [settings.destinations, settings.doubleTableAtNight, settings.guaritaSurchargeCents]);

  const visible = useMemo(() => {
    const t = normalizeSearch(q);
    return t ? rows.filter((r) => normalizeSearch(r.name).includes(t)) : rows;
  }, [rows, q]);

  const update = (id: string, patch: Partial<Row>) => {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setDirty(true);
  };

  const save = async () => {
    const bad = rows.find((r) => !r.name.trim() || !(parseBRLToCents(r.price) > 0));
    if (bad) {
      toast(`Confira o destino "${bad.name || '(sem nome)'}": nome e preço são obrigatórios.`, 'error');
      return;
    }
    try {
      await repo.saveSettings({
        destinations: rows.map((r) => ({ id: r.id, name: r.name.trim(), priceCents: parseBRLToCents(r.price) })),
        doubleTableAtNight: double,
        guaritaSurchargeCents: Math.max(0, parseBRLToCents(guarita) || 0),
      });
      setDirty(false);
      toast('Tabela de preços salva');
    } catch (e) {
      toast(e instanceof ValidationError ? e.message : 'Erro ao salvar a tabela', 'error');
    }
  };

  return (
    <Card className="space-y-3">
      <p className="text-xs text-ink-3">
        Ao escolher o bairro na corrida, o valor vem desta tabela. Corridas já registradas não mudam quando você altera um preço.
      </p>
      <label className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 px-3.5 py-3">
        <span className="text-sm">Dobrar a tabela após a meia-noite</span>
        <input type="checkbox" className="h-5 w-5 accent-[#22c55e]" checked={double} onChange={(e) => { setDouble(e.target.checked); setDirty(true); }} />
      </label>
      <label className="flex items-center justify-between gap-3">
        <span className="text-sm">Acréscimo Guarita PA4</span>
        <Input prefix="R$" inputMode="decimal" className="w-32" value={guarita} onChange={(e) => { setGuarita(e.target.value); setDirty(true); }} />
      </label>

      <div className="relative">
        <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
        <Input placeholder={`Buscar entre ${rows.length} destinos`} value={q} onChange={(e) => setQ(e.target.value)} className="pl-10" />
      </div>

      <div className="max-h-[420px] divide-y divide-line/60 overflow-y-auto rounded-xl border border-line">
        {visible.map((r) => (
          <div key={r.id} className="flex items-center gap-2 bg-surface-2 px-2 py-1.5">
            <input
              value={r.name}
              onChange={(e) => update(r.id, { name: e.target.value })}
              className="h-10 min-w-0 flex-1 rounded-lg bg-transparent px-2 text-[15px] outline-none focus:bg-surface-3"
              aria-label="Nome do destino"
            />
            <div className="relative w-28 shrink-0">
              <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-xs text-ink-3">R$</span>
              <input
                value={r.price}
                inputMode="decimal"
                onChange={(e) => update(r.id, { price: e.target.value })}
                className={cx('h-10 w-full rounded-lg bg-surface-3 pl-8 pr-2 text-right tabular outline-none', !(parseBRLToCents(r.price) > 0) && 'ring-1 ring-expense')}
                aria-label={`Preço de ${r.name}`}
              />
            </div>
            <IconButton
              icon={Trash2}
              label={`Remover ${r.name}`}
              className="h-9 w-9 text-ink-3"
              onClick={async () => {
                if (await confirm({ title: `Remover "${r.name}"?`, text: 'O destino sai da tabela. Corridas já registradas continuam com o nome e o valor.', confirmLabel: 'Remover', danger: true })) {
                  setRows((rs) => rs.filter((x) => x.id !== r.id));
                  setDirty(true);
                }
              }}
            />
          </div>
        ))}
        {visible.length === 0 && <p className="bg-surface-2 px-3 py-4 text-sm text-ink-3">Nenhum destino encontrado.</p>}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          size="sm"
          icon={Plus}
          onClick={() => {
            const name = q.trim() || 'Novo destino';
            setRows((rs) => [{ id: newDestinationId(name), name, price: '' }, ...rs]);
            setDirty(true);
          }}
        >
          {q.trim() ? `Adicionar "${q.trim()}"` : 'Adicionar destino'}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          icon={RotateCcw}
          onClick={async () => {
            if (await confirm({ title: 'Restaurar a tabela original?', text: `Volta aos ${DEFAULT_DESTINATIONS.length} destinos da tabela 2026 da Central Moto Táxi. Suas alterações na tabela serão perdidas.`, confirmLabel: 'Restaurar' })) {
              setRows(toRows(DEFAULT_DESTINATIONS));
              setDirty(true);
            }
          }}
        >
          Tabela original
        </Button>
      </div>
      <Button block variant={dirty ? 'income' : 'secondary'} onClick={save} disabled={!dirty}>
        {dirty ? 'Salvar tabela de preços' : 'Tabela salva'}
      </Button>
      <p className="text-[11px] text-ink-3">Exemplo agora: Centro {formatBRL(rows.find((r) => r.id === 'centro') ? parseBRLToCents(rows.find((r) => r.id === 'centro')!.price) : 700)} de dia{double ? `, ${formatBRL((rows.find((r) => r.id === 'centro') ? parseBRLToCents(rows.find((r) => r.id === 'centro')!.price) : 700) * 2)} na madrugada` : ''}.</p>
    </Card>
  );
}
