import { useMemo } from 'react';
import { Brain, CheckCircle2, CircleHelp, FileJson, FileSpreadsheet, FileText, Target } from 'lucide-react';
import { useData } from '../actions';
import { AlertBox, Button, Card, Chips, Page, ProgressBar, Row, SectionTitle, Stat, useFeedback } from '../../components/ui';
import { PeriodFilter, describeRange, rangeFor, usePeriod } from '../../components/PeriodFilter';
import { inRange, reserveBalance, summarize } from '../../domain/finance';
import { buildInsights, byWeekday, dailySeries, midnightSplit, ridesByHour, typeSplit } from '../../domain/analytics';
import { computeProjection } from '../../domain/projections';
import { formatBRL, formatKm, formatLiters, formatPercent } from '../../domain/money';
import { formatDateBR, formatDuration, todayISO } from '../../domain/dates';
import { navigate, useRoute } from '../../lib/router';
import { CumulativeProfitChart, DailyRevenueProfitChart, FuelChart, HourChart, KmChart, SplitChart, WeekdayChart } from './Charts';
import { buildCsv, buildReportHtml, csvFilename, downloadFile, reportFilename, backupFilename, type CsvKind } from '../../lib/export';
import { repo } from '../../db/repository';

type Tab = 'resumo' | 'graficos' | 'inteligencia' | 'metas' | 'exportar';
const TABS: { value: Tab; label: string }[] = [
  { value: 'resumo', label: 'Resumo' },
  { value: 'graficos', label: 'Gráficos' },
  { value: 'inteligencia', label: 'Inteligência' },
  { value: 'metas', label: 'Metas' },
  { value: 'exportar', label: 'Exportar' },
];

export function ReportsPage() {
  const d = useData();
  const { query } = useRoute();
  const tab = (TABS.some((t) => t.value === query.get('aba')) ? query.get('aba') : 'resumo') as Tab;
  const [period, setPeriod] = usePeriod('tudo');
  const today = todayISO(d.now);
  const range = rangeFor(period, today);
  const summary = useMemo(() => summarize(d.analysis, d.data, range), [d.analysis, d.data, range.start, range.end]); // eslint-disable-line react-hooks/exhaustive-deps
  const fuelByDate = useMemo(() => {
    const m = new Map<string, number>();
    for (const f of d.fuel) if (inRange(f.date, range)) m.set(f.date, (m.get(f.date) ?? 0) + f.totalCents);
    return m;
  }, [d.fuel, range.start, range.end]); // eslint-disable-line react-hooks/exhaustive-deps
  const daily = useMemo(() => dailySeries(summary, fuelByDate), [summary, fuelByDate]);
  const insights = useMemo(() => buildInsights(summary, d.analysis), [summary, d.analysis]);
  const projection = useMemo(() => computeProjection(d.analysis, d.settings, today), [d.analysis, d.settings, today]);
  const reserve = reserveBalance(d.analysis, d.expenses);

  return (
    <Page title="Relatórios" subtitle={tab === 'metas' ? `Temporada ${formatDateBR(d.settings.operationStart)} – ${formatDateBR(d.settings.operationEnd)}` : describeRange(range)}>
      <Chips value={tab} onChange={(v) => navigate('relatorios', { aba: v })} options={TABS} />
      {tab !== 'metas' && <PeriodFilter value={period} onChange={setPeriod} />}

      {tab === 'resumo' && (
        <>
          <Card>
            <p className="text-sm font-semibold">Resultado operacional (estimado)</p>
            <div className="mt-2">
              <Row label="Faturamento bruto" value={formatBRL(summary.grossCents)} tone="income" />
              <Row label="(−) Combustível consumido" value={formatBRL(summary.fuelCostCents)} tone="expense" />
              <Row label="(−) Reserva de manutenção" value={formatBRL(summary.reserveCents)} tone="expense" />
              <Row label="Lucro operacional" value={formatBRL(summary.operationalProfitCents)} tone={summary.operationalProfitCents >= 0 ? 'income' : 'expense'} strong />
              <Row label="(−) Despesas adicionais" value={formatBRL(summary.otherExpensesCents)} tone="expense" />
              <Row label="Lucro após despesas" value={formatBRL(summary.netAfterExpensesCents)} tone={summary.netAfterExpensesCents >= 0 ? 'income' : 'expense'} strong />
            </div>
          </Card>
          <Card>
            <p className="text-sm font-semibold">Fluxo de caixa real</p>
            <div className="mt-2">
              <Row label="Entradas (corridas)" value={formatBRL(summary.grossCents)} tone="income" />
              <Row label="Abastecimentos pagos" value={`− ${formatBRL(summary.fuelPurchasedCents)}`} tone="expense" />
              <Row label="Manutenções pagas" value={`− ${formatBRL(summary.maintenancePaidCents)}`} tone="expense" />
              <Row label="Outras despesas" value={`− ${formatBRL(summary.otherExpensesCents)}`} tone="expense" />
              <Row label="Saldo de caixa" value={formatBRL(summary.cashFlowCents)} tone={summary.cashFlowCents >= 0 ? 'income' : 'expense'} strong />
            </div>
            <p className="mt-2 text-xs text-ink-3">
              Caixa ≠ lucro: parte do dinheiro abastecido ainda está no tanque ({formatLiters(d.analysis.tank.liters)} ≈ {formatBRL(d.analysis.tank.valueCents)}) e a reserva de manutenção é uma provisão (saldo {formatBRL(reserve.balanceCents)}).
            </p>
          </Card>
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Corridas" value={summary.rideCount} sub={`Média ${formatBRL(summary.avgPerRideCents)}`} />
            <Stat label="Lucro / corrida" value={formatBRL(summary.avgProfitPerRideCents)} tone="income" />
            <Stat label="Horas em turno" value={formatDuration(summary.minutesWorked)} sub={`${summary.shiftCount} turno(s)`} />
            <Stat label="Lucro / hora" value={summary.profitPerHourCents != null ? formatBRL(summary.profitPerHourCents) : '—'} tone="income" />
            <Stat label="Quilometragem" value={formatKm(summary.km)} />
            <Stat label="Litros comprados" value={formatLiters(summary.litersPurchased)} />
          </div>
        </>
      )}

      {tab === 'graficos' && (
        <>
          <DailyRevenueProfitChart data={daily} />
          <CumulativeProfitChart data={daily} />
          <HourChart data={ridesByHour(summary)} />
          <WeekdayChart data={byWeekday(summary)} />
          <SplitChart title="Urbanas × BTN" subtitle="Receita por tipo de corrida" data={typeSplit(summary)} />
          <SplitChart title="Antes × depois da meia-noite" subtitle="Receita por período tarifário" data={midnightSplit(summary)} />
          <FuelChart data={daily} />
          <KmChart data={daily} />
        </>
      )}

      {tab === 'inteligencia' && (
        <>
          <Card className="flex items-center gap-3 bg-gradient-to-br from-[#0d2238] to-surface">
            <Brain size={22} className="text-info" />
            <p className="text-sm text-ink-2">Análises calculadas apenas com os seus registros reais. Sem dados suficientes, o app avisa — nada é inventado.</p>
          </Card>
          {insights.map((i) => (
            <Card key={i.id}>
              <div className="flex items-start gap-3">
                {i.sufficient ? <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-income" /> : <CircleHelp size={18} className="mt-0.5 shrink-0 text-ink-3" />}
                <div className="min-w-0">
                  <p className="text-[13px] text-ink-2">{i.question}</p>
                  <p className={`mt-0.5 text-lg font-semibold ${i.sufficient ? 'text-ink' : 'text-ink-3'}`}>{i.answer}</p>
                  {i.detail && <p className="mt-0.5 text-xs text-ink-3">{i.detail}</p>}
                </div>
              </div>
            </Card>
          ))}
        </>
      )}

      {tab === 'metas' && <GoalsSection projection={projection} />}

      {tab === 'exportar' && <ExportSection range={range} summary={summary} insights={insights} projection={projection} reserve={reserve} />}
    </Page>
  );
}

function GoalsSection({ projection: p }: { projection: ReturnType<typeof computeProjection> }) {
  return (
    <>
      <Card>
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Target size={17} className="text-income" /> Meta da temporada (lucro operacional)
        </div>
        <div className="mt-3 flex items-baseline justify-between">
          <p className="text-3xl font-bold tabular text-income">{formatBRL(p.achievedCents)}</p>
          <p className="text-sm tabular text-ink-3">de {formatBRL(p.goalCents)}</p>
        </div>
        <div className="mt-2">
          <ProgressBar ratio={p.ratio} />
        </div>
        <div className="mt-3">
          <Row label="Alcançado" value={formatPercent(p.ratio, 1)} />
          <Row label="Falta" value={formatBRL(p.missingCents)} tone="warn" />
          <Row label="Dias decorridos / restantes" value={`${p.elapsedDays} / ${p.remainingDays}`} />
          <Row label="Dias trabalhados" value={p.workedDays} />
          <Row label="Necessário por dia (calendário)" value={p.neededPerDayCents != null ? formatBRL(p.neededPerDayCents) : '—'} />
          <Row label={`Necessário por dia planejado (${p.plannedRemainingWorkDays})`} value={p.neededPerPlannedWorkDayCents != null ? formatBRL(p.neededPerPlannedWorkDayCents) : '—'} />
          <Row label="Média real por dia (inclui folgas)" value={p.avgPerCalendarDayCents != null ? formatBRL(p.avgPerCalendarDayCents) : '—'} />
          <Row label="Média por dia trabalhado" value={p.avgPerWorkedDayCents != null ? formatBRL(p.avgPerWorkedDayCents) : '—'} />
        </div>
        {p.status === 'antes_do_inicio' && <p className="mt-2 text-xs text-ink-3">A temporada ainda não começou.</p>}
      </Card>

      <SectionTitle>Metas por período</SectionTitle>
      {p.periodGoals.map((g) => (
        <Card key={g.label}>
          <div className="flex items-baseline justify-between">
            <p className="text-sm font-semibold">{g.label}</p>
            <p className="text-sm tabular">
              <span className="font-semibold text-income">{formatBRL(g.achievedCents)}</span>
              <span className="text-ink-3"> / {formatBRL(g.targetCents)}</span>
            </p>
          </div>
          <div className="mt-2">
            <ProgressBar ratio={g.ratio} tone={g.ratio >= 1 ? 'income' : 'warn'} />
          </div>
          <p className="mt-1.5 text-xs text-ink-3">
            {g.ratio >= 1 ? 'Meta batida!' : `Faltam ${formatBRL(g.missingCents)}`} · {formatPercent(g.ratio)}
          </p>
        </Card>
      ))}

      <SectionTitle>Projeção até o encerramento</SectionTitle>
      {!p.sufficient ? (
        <AlertBox level="info" title="Dados insuficientes para projetar" detail={p.insufficientReason} />
      ) : (
        <div className="space-y-3">
          {p.scenarios.map((s) => (
            <Card key={s.key}>
              <div className="flex items-baseline justify-between">
                <p className="text-sm font-semibold">{s.label}</p>
                <p className={`text-xl font-bold tabular ${s.totalCents >= p.goalCents ? 'text-income' : 'text-warn'}`}>{formatBRL(s.totalCents)}</p>
              </div>
              <p className="mt-1 text-xs text-ink-3">
                {s.explanation} Restante projetado: {formatBRL(s.remainderCents)} · {s.totalCents >= p.goalCents ? 'atinge a meta' : `fica ${formatBRL(p.goalCents - s.totalCents)} abaixo da meta`}.
              </p>
            </Card>
          ))}
        </div>
      )}
      <p className="px-1 text-xs text-ink-3">Edite a meta, as datas e os dias planejados em Configurações.</p>
    </>
  );
}

function ExportSection({
  range,
  summary,
  insights,
  projection,
  reserve,
}: {
  range: ReturnType<typeof rangeFor>;
  summary: ReturnType<typeof summarize>;
  insights: ReturnType<typeof buildInsights>;
  projection: ReturnType<typeof computeProjection>;
  reserve: ReturnType<typeof reserveBalance>;
}) {
  const d = useData();
  const { toast } = useFeedback();
  const csv = async (kind: CsvKind) => {
    const backup = await repo.exportBackup();
    await downloadFile(csvFilename(kind), buildCsv(kind, backup, d.analysis), 'text/csv;charset=utf-8');
  };
  return (
    <>
      <Card className="space-y-2">
        <p className="text-sm font-semibold">Relatório financeiro</p>
        <p className="text-xs text-ink-3">Arquivo HTML do período selecionado ({describeRange(range)}). Abra no navegador e use “Imprimir → Salvar como PDF”.</p>
        <Button
          block
          icon={FileText}
          onClick={() =>
            downloadFile(
              reportFilename(),
              buildReportHtml({ rangeLabel: describeRange(range), range, summary, analysis: d.analysis, reserve, insights, projection }),
              'text/html;charset=utf-8',
            )
          }
        >
          Baixar relatório
        </Button>
      </Card>
      <Card className="space-y-2">
        <p className="text-sm font-semibold">Planilhas CSV (todo o histórico)</p>
        <p className="text-xs text-ink-3">Separador “;” e vírgula decimal — abre direto no Excel/Numbers em português.</p>
        <div className="grid grid-cols-2 gap-2">
          {(['corridas', 'abastecimentos', 'turnos', 'despesas'] as CsvKind[]).map((k) => (
            <Button key={k} variant="secondary" icon={FileSpreadsheet} onClick={() => csv(k)} className="capitalize">
              {k}
            </Button>
          ))}
        </div>
      </Card>
      <Card className="space-y-2">
        <p className="text-sm font-semibold">Backup completo (JSON)</p>
        <p className="text-xs text-ink-3">Todos os registros e configurações. Use para restaurar em outro aparelho.</p>
        <Button
          block
          variant="secondary"
          icon={FileJson}
          onClick={async () => {
            const b = await repo.exportBackup();
            await downloadFile(backupFilename(), JSON.stringify(b, null, 2), 'application/json');
            await repo.markBackupDone();
            toast('Backup gerado');
          }}
        >
          Exportar backup JSON
        </Button>
      </Card>
    </>
  );
}
