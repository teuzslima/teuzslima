import type { BackupFile } from '../domain/types';
import type { Analysis, DateRange, PeriodSummary, ReserveBalance } from '../domain/finance';
import { PAYMENT_LABEL, RIDE_TYPE_LABEL, SHIFT_TYPE_LABEL, expenseCategoryLabel } from '../domain/defaults';
import { formatDateBR, formatDuration } from '../domain/dates';
import { formatBRL, formatKm, formatLiters, formatNumber, formatPerKm } from '../domain/money';
import type { Insight } from '../domain/analytics';
import type { ProjectionResult } from '../domain/projections';

/** Baixa um arquivo gerado localmente (nada é enviado a servidores). */
export async function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  // No iPhone (PWA), o compartilhamento nativo permite salvar em Arquivos/iCloud.
  const file = typeof File !== 'undefined' ? new File([blob], filename, { type: mime }) : null;
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  if (isIOS && file && nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function stamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}

export function backupFilename() {
  return `moto-control-backup_${stamp()}.json`;
}

/* ------------------------------ CSV ------------------------------ */

const dec = (n: number | null | undefined, digits = 2) => (n == null || !Number.isFinite(n) ? '' : n.toFixed(digits).replace('.', ','));
const money = (c: number | null | undefined) => dec(c == null ? null : c / 100, 2);

function csv(rows: (string | number | null | undefined)[][]): string {
  const esc = (v: string | number | null | undefined) => {
    const s = v == null ? '' : String(v);
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\uFEFF' + rows.map((r) => r.map(esc).join(';')).join('\r\n');
}

export type CsvKind = 'corridas' | 'abastecimentos' | 'turnos' | 'despesas';

export function buildCsv(kind: CsvKind, backup: BackupFile, analysis: Analysis): string {
  switch (kind) {
    case 'corridas':
      return csv([
        ['id', 'data', 'horario', 'dia_operacional', 'tipo', 'destino', 'guarita', 'valor_R$', 'tarifa_sugerida_R$', 'km', 'pagamento', 'turno_id', 'periodo_tarifa', 'observacoes'],
        ...analysis.rides.map((r) => [r.id, formatDateBR(r.date), r.time, formatDateBR(r.opDate), RIDE_TYPE_LABEL[r.type], r.destinationName ?? '', r.guarita ? 'sim' : '', money(r.valueCents), money(r.suggestedCents), dec(r.km, 1), PAYMENT_LABEL[r.payment], r.shiftId ?? '', r.period, r.notes ?? '']),
      ]);
    case 'abastecimentos':
      return csv([
        ['id', 'data', 'horario', 'valor_R$', 'litros', 'preco_litro_R$', 'hodometro', 'tipo', 'observacoes'],
        ...backup.fuel
          .slice()
          .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
          .map((f) => [f.id, formatDateBR(f.date), f.time, money(f.totalCents), dec(f.liters, 3), dec(f.pricePerLiterCents / 100, 3), dec(f.odometer, 1), f.fillType, f.notes ?? '']),
      ]);
    case 'turnos':
      return csv([
        ['id', 'tipo', 'inicio', 'fim', 'duracao_h', 'hodometro_inicial', 'hodometro_final', 'km', 'fonte_km', 'km_sem_passageiro', 'corridas', 'bruto_R$', 'combustivel_R$', 'reserva_R$', 'lucro_R$', 'lucro_hora_R$', 'situacao'],
        ...analysis.shifts
          .slice()
          .reverse()
          .map((v) => [
            v.shift.id,
            SHIFT_TYPE_LABEL[v.shift.type],
            `${formatDateBR(v.shift.startDate)} ${v.shift.startTime}`,
            v.shift.endDate ? `${formatDateBR(v.shift.endDate)} ${v.shift.endTime}` : '',
            dec(v.durationMin / 60, 2),
            dec(v.shift.odometerStart, 1),
            dec(v.shift.odometerEnd, 1),
            dec(v.km, 1),
            v.kmSource,
            dec(v.deadheadKm, 1),
            v.rides.length,
            money(v.grossCents),
            money(v.fuelCostCents),
            money(v.reserveCents),
            money(v.profitCents),
            money(v.profitPerHourCents),
            v.shift.status,
          ]),
      ]);
    case 'despesas':
      return csv([
        ['id', 'data', 'tipo', 'categoria', 'valor_R$', 'hodometro', 'descricao'],
        ...backup.expenses
          .slice()
          .sort((a, b) => a.date.localeCompare(b.date))
          .map((e) => [e.id, formatDateBR(e.date), e.kind === 'manutencao' ? 'Manutenção' : 'Outra', expenseCategoryLabel(e.category), money(e.valueCents), dec(e.odometer, 1), e.description ?? '']),
      ]);
  }
}

/* ------------------------------ Relatório financeiro (HTML) ------------------------------ */

const escHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function buildReportHtml(p: {
  rangeLabel: string;
  range: DateRange;
  summary: PeriodSummary;
  analysis: Analysis;
  reserve: ReserveBalance;
  insights: Insight[];
  projection: ProjectionResult;
}): string {
  const { summary: s, analysis: a, reserve, insights, projection } = p;
  const row = (l: string, v: string, cls = '') => `<tr><td>${escHtml(l)}</td><td class="v ${cls}">${escHtml(v)}</td></tr>`;
  const days = s.days
    .filter((d) => d.rides > 0)
    .map((d) => `<tr><td>${formatDateBR(d.date)}</td><td class="v">${d.rides}</td><td class="v">${formatBRL(d.grossCents)}</td><td class="v">${formatKm(d.km)}</td><td class="v">${formatBRL(d.fuelCostCents)}</td><td class="v">${formatBRL(d.reserveCents)}</td><td class="v">${formatBRL(d.profitCents)}</td></tr>`)
    .join('');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Relatório Moto Control — ${escHtml(p.rangeLabel)}</title>
<style>
body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#111;max-width:820px;margin:24px auto;padding:0 16px;line-height:1.4}
h1{margin:0 0 4px}h2{margin-top:28px;border-bottom:2px solid #111;padding-bottom:4px;font-size:18px}
table{width:100%;border-collapse:collapse;font-size:14px}td,th{padding:6px 4px;border-bottom:1px solid #ddd;text-align:left}
.v{text-align:right;font-variant-numeric:tabular-nums}.pos{color:#0a7d2c}.neg{color:#c62828}.muted{color:#666;font-size:13px}
.total td{font-weight:700;border-top:2px solid #111}
@media print{body{margin:0}}
</style></head><body>
<h1>Moto Control — Relatório financeiro</h1>
<p class="muted">Período: ${escHtml(p.rangeLabel)} · Gerado em ${new Date().toLocaleString('pt-BR')}</p>

<h2>Resultado operacional (estimado)</h2>
<table>
${row('Faturamento bruto', formatBRL(s.grossCents), 'pos')}
${row('(−) Combustível consumido', formatBRL(s.fuelCostCents), 'neg')}
${row('(−) Reserva de manutenção', formatBRL(s.reserveCents), 'neg')}
<tr class="total"><td>Lucro operacional</td><td class="v">${formatBRL(s.operationalProfitCents)}</td></tr>
${row('(−) Despesas adicionais', formatBRL(s.otherExpensesCents), 'neg')}
<tr class="total"><td>Lucro após despesas adicionais</td><td class="v">${formatBRL(s.netAfterExpensesCents)}</td></tr>
</table>

<h2>Fluxo de caixa real</h2>
<table>
${row('Entradas (corridas)', formatBRL(s.grossCents), 'pos')}
${row('Saídas: abastecimentos', formatBRL(s.fuelPurchasedCents), 'neg')}
${row('Saídas: manutenções pagas', formatBRL(s.maintenancePaidCents), 'neg')}
${row('Saídas: outras despesas', formatBRL(s.otherExpensesCents), 'neg')}
<tr class="total"><td>Saldo de caixa</td><td class="v">${formatBRL(s.cashFlowCents)}</td></tr>
</table>
<p class="muted">A diferença entre caixa e lucro vem do combustível ainda no tanque e da reserva de manutenção não utilizada.</p>

<h2>Operação</h2>
<table>
${row('Corridas', String(s.rideCount))}
${row('Média por corrida', formatBRL(s.avgPerRideCents))}
${row('Lucro médio por corrida', formatBRL(s.avgProfitPerRideCents))}
${row('Turnos', String(s.shiftCount))}
${row('Horas em turno', formatDuration(s.minutesWorked))}
${row('Lucro por hora', s.profitPerHourCents != null ? formatBRL(s.profitPerHourCents) : '—')}
${row('Quilometragem', formatKm(s.km))}
${row('Litros comprados', formatLiters(s.litersPurchased))}
${row('Consumo usado no cálculo', `${formatNumber(a.kmPerLiterUsed, 1)} km/l (${a.kmPerLiterIsReal ? 'real' : 'referência'})`)}
${row('Custo de combustível por km', formatPerKm(s.km > 0 ? s.fuelCostCents / s.km : a.fuelCostPerKmCents))}
${row('Estoque estimado no tanque', `${formatLiters(a.tank.liters)} (${formatBRL(a.tank.valueCents)})`)}
${row('Reserva de manutenção (saldo geral)', formatBRL(reserve.balanceCents))}
</table>

<h2>Meta da temporada</h2>
<table>
${row('Meta', formatBRL(projection.goalCents))}
${row('Acumulado', formatBRL(projection.achievedCents))}
${row('Falta', formatBRL(projection.missingCents))}
${projection.scenarios.map((sc) => row(`Projeção ${sc.label.toLowerCase()}`, formatBRL(sc.totalCents))).join('')}
</table>
${projection.sufficient ? '' : `<p class="muted">${escHtml(projection.insufficientReason ?? '')}</p>`}

<h2>Inteligência do Mototáxi</h2>
<table>${insights.map((i) => `<tr><td>${escHtml(i.question)}<div class="muted">${escHtml(i.detail ?? '')}</div></td><td class="v">${escHtml(i.answer)}</td></tr>`).join('')}</table>

<h2>Por dia</h2>
${days ? `<table><tr><th>Dia</th><th class="v">Corridas</th><th class="v">Bruto</th><th class="v">km</th><th class="v">Combustível</th><th class="v">Reserva</th><th class="v">Lucro</th></tr>${days}</table>` : '<p class="muted">Sem dias trabalhados no período.</p>'}
</body></html>`;
}

export function reportFilename() {
  return `moto-control-relatorio_${stamp()}.html`;
}
export function csvFilename(kind: CsvKind) {
  return `moto-control-${kind}_${stamp()}.csv`;
}
