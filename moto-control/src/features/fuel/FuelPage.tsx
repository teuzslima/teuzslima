import { useMemo } from 'react';
import { Droplet, Fuel, Gauge, Plus, Trash2, Wallet } from 'lucide-react';
import { useActions, useData } from '../actions';
import { AlertBox, Badge, Button, Card, EmptyState, IconButton, Page, ProgressBar, Row, SectionTitle, Stat } from '../../components/ui';
import { PeriodFilter, rangeFor, usePeriod } from '../../components/PeriodFilter';
import { inRange, summarize, theoreticalCostPerKmCents } from '../../domain/finance';
import { fuelPurchaseStats, sortFuel } from '../../domain/fuel';
import { formatBRL, formatKm, formatLiters, formatNumber, formatPerKm, formatPricePerLiter } from '../../domain/money';
import { formatDateBR, todayISO } from '../../domain/dates';

export function FuelPage() {
  const d = useData();
  const a = useActions();
  const [period, setPeriod] = usePeriod('tudo');
  const range = rangeFor(period, todayISO(d.now));
  const records = useMemo(() => sortFuel(d.fuel).reverse(), [d.fuel]);
  const inPeriod = records.filter((r) => inRange(r.date, range));
  const stats = fuelPurchaseStats(inPeriod);
  const summary = useMemo(() => summarize(d.analysis, d.data, range), [d.analysis, d.data, range.start, range.end]); // eslint-disable-line react-hooks/exhaustive-deps
  const c = d.analysis.consumption;
  const tank = d.analysis.tank;
  const cap = d.settings.tankCapacityLiters;
  const refCost = theoreticalCostPerKmCents(d.settings.referenceFuelPriceCents, d.settings.referenceKmPerLiter);
  const intervalByTo = new Map(c.intervals.map((i) => [i.toId, i]));

  return (
    <Page title="Abastecimentos" subtitle="Compras, estoque do tanque e consumo real" action={<Button size="sm" icon={Plus} onClick={() => a.openFuel()}>Abastecer</Button>}>
      {/* Tanque */}
      <Card>
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold">Estoque estimado no tanque</p>
          <Droplet size={18} className="text-warn" />
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <p className="text-3xl font-bold tabular">{formatLiters(tank.liters)}</p>
          <p className="text-sm text-ink-3 tabular">≈ {formatBRL(tank.valueCents)}</p>
        </div>
        {cap > 0 && (
          <div className="mt-3">
            <ProgressBar ratio={tank.liters / cap} tone={tank.liters / cap < 0.2 ? 'expense' : 'warn'} />
            <p className="mt-1 text-xs text-ink-3">Capacidade configurada: {formatLiters(cap)}</p>
          </div>
        )}
        <p className="mt-2 text-xs text-ink-3">
          Litros comprados − litros consumidos (km ÷ {formatNumber(d.analysis.kmPerLiterUsed, 1)} km/l). O custo do combustível só vira despesa quando é consumido.
        </p>
        {cap > 0 && tank.liters > cap * 1.05 && (
          <div className="mt-3">
            <AlertBox level="aviso" title="Estoque acima da capacidade do tanque" detail="Provavelmente há quilometragem não registrada (turnos sem hodômetro) ou consumo real diferente da referência." />
          </div>
        )}
      </Card>

      {/* Consumo */}
      <div className="grid grid-cols-2 gap-3">
        <Stat
          label="Consumo real"
          icon={Gauge}
          tone={c.averageKmPerLiter != null ? 'income' : 'neutral'}
          value={c.averageKmPerLiter != null ? `${formatNumber(c.averageKmPerLiter, 1)} km/l` : 'Insuficiente'}
          sub={c.averageKmPerLiter != null ? `${c.intervals.length} intervalo(s) completo→completo` : `Referência: ${formatNumber(d.settings.referenceKmPerLiter, 0)} km/l. Faça 2 abastecimentos completos com hodômetro.`}
        />
        <Stat
          label="Custo real por km"
          icon={Fuel}
          tone="expense"
          value={c.realCostPerKmCents != null ? formatPerKm(c.realCostPerKmCents) : 'Insuficiente'}
          sub={`Teórico: ${formatPerKm(refCost)}`}
        />
      </div>
      {c.warnings.map((w) => (
        <AlertBox key={w} level="aviso" title="Hodômetro inconsistente" detail={w} />
      ))}

      <SectionTitle>Compras no período</SectionTitle>
      <PeriodFilter value={period} onChange={setPeriod} />
      <div className="grid grid-cols-2 gap-3">
        <Stat label="Dinheiro em abastecimentos" value={formatBRL(stats.spentCents)} tone="expense" icon={Wallet} sub={`${stats.count} abastecimento(s)`} />
        <Stat label="Litros adquiridos" value={formatLiters(stats.liters)} icon={Droplet} sub={`Preço médio ${formatPricePerLiter(stats.avgPricePerLiterCents)}`} />
      </div>
      <Card>
        <Row label="Combustível consumido (despesa)" value={formatBRL(summary.fuelCostCents)} tone="expense" />
        <Row label="Quilometragem no período" value={formatKm(summary.km)} />
        <Row label="Custo médio usado" value={formatPerKm(summary.km > 0 ? summary.fuelCostCents / summary.km : d.analysis.fuelCostPerKmCents)} />
      </Card>

      <SectionTitle>Histórico</SectionTitle>
      {inPeriod.length === 0 ? (
        <EmptyState icon={Fuel} title="Nenhum abastecimento" text="Registre cada abastecimento com o hodômetro para calcular o consumo real." action={<Button onClick={() => a.openFuel()}>Registrar abastecimento</Button>} />
      ) : (
        <Card className="divide-y divide-line/60 p-0">
          {inPeriod.map((r) => {
            const interval = intervalByTo.get(r.id);
            return (
              <div key={r.id} className="flex items-center gap-3 px-4 py-3">
                <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => a.openFuel(r)}>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-warn-soft text-warn">
                    <Fuel size={18} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1.5 text-[15px] font-medium">
                      {formatLiters(r.liters)}
                      <Badge tone={r.fillType === 'completo' ? 'info' : 'neutral'}>{r.fillType}</Badge>
                      {interval && <Badge tone="income">{formatNumber(interval.kmPerLiter, 1)} km/l</Badge>}
                    </p>
                    <p className="truncate text-xs text-ink-3">
                      {formatDateBR(r.date)} {r.time} · {formatPricePerLiter(r.pricePerLiterCents)}/L
                      {r.odometer != null ? ` · ${formatNumber(r.odometer, 1)} km` : ' · sem hodômetro'}
                    </p>
                  </div>
                  <span className="font-semibold tabular text-expense">{formatBRL(r.totalCents)}</span>
                </button>
                <IconButton icon={Trash2} label="Excluir abastecimento" className="h-9 w-9 text-ink-3" onClick={() => a.deleteFuel(r)} />
              </div>
            );
          })}
        </Card>
      )}
    </Page>
  );
}
