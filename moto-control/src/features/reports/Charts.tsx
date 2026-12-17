import { useState, type ReactNode } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Table2 } from 'lucide-react';
import { Card } from '../../components/ui';
import type { DailyPoint } from '../../domain/analytics';
import { formatBRL, formatNumber } from '../../domain/money';

/* Paleta validada para fundo escuro (#14171c): azul/verde e azul/laranja passam CVD e contraste. */
export const C = {
  blue: '#338ced',
  orange: '#e76624',
  green: '#0aac23',
  red: '#eb6263',
  grid: '#262c35',
  axis: '#6b7482',
};

const brl = (v: number) => formatBRL(v * 100);
const brlShort = (v: number) => (Math.abs(v) >= 1000 ? `R$${formatNumber(v / 1000, 1)}k` : `R$${Math.round(v)}`);

const axisProps = {
  stroke: C.axis,
  tick: { fill: C.axis, fontSize: 11 },
  tickLine: false,
  axisLine: false,
} as const;

function DarkTooltip({ active, payload, label, fmt }: { active?: boolean; payload?: { name: string; value: number; color: string; payload: Record<string, unknown> }[]; label?: string; fmt: (name: string, v: number, p: Record<string, unknown>) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-line bg-surface-2/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      <p className="mb-1 font-semibold text-ink">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2 text-ink-2">
          <span className="h-2 w-2 rounded-sm" style={{ background: p.color }} />
          {p.name}: <span className="font-semibold text-ink tabular">{fmt(p.name, p.value, p.payload)}</span>
        </p>
      ))}
    </div>
  );
}

function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap gap-3 text-xs text-ink-2">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

export function ChartCard({
  title,
  subtitle,
  empty,
  legend,
  table,
  children,
  height = 200,
}: {
  title: string;
  subtitle?: string;
  empty: boolean;
  legend?: { label: string; color: string }[];
  table: { head: string[]; rows: (string | number)[][] };
  children: ReactNode;
  height?: number;
}) {
  const [showTable, setShowTable] = useState(false);
  return (
    <Card>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">{title}</p>
          {subtitle && <p className="text-xs text-ink-3">{subtitle}</p>}
        </div>
        {!empty && (
          <button
            className="grid h-8 w-8 place-items-center rounded-lg text-ink-3 hover:bg-surface-2"
            onClick={() => setShowTable((v) => !v)}
            aria-label={showTable ? 'Ver gráfico' : 'Ver tabela'}
            title={showTable ? 'Ver gráfico' : 'Ver tabela'}
          >
            {showTable ? <BarChart3 size={16} /> : <Table2 size={16} />}
          </button>
        )}
      </div>
      {empty ? (
        <p className="mt-3 rounded-xl bg-surface-2 px-3 py-6 text-center text-sm text-ink-3">Sem dados registrados no período.</p>
      ) : showTable ? (
        <div className="mt-3 max-h-72 overflow-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-surface text-ink-3">
              <tr>
                {table.head.map((h, i) => (
                  <th key={h} className={`py-1.5 font-medium ${i ? 'text-right' : 'text-left'}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular">
              {table.rows.map((r, i) => (
                <tr key={i} className="border-t border-line/60">
                  {r.map((c, j) => (
                    <td key={j} className={`py-1.5 ${j ? 'text-right' : ''}`}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          {legend && legend.length > 1 && (
            <div className="mt-2">
              <Legend items={legend} />
            </div>
          )}
          <div className="mt-2 -ml-2" style={{ height }}>
            <ResponsiveContainer width="100%" height="100%">
              {children as React.ReactElement}
            </ResponsiveContainer>
          </div>
        </>
      )}
    </Card>
  );
}

/* ------------------------------ Gráficos ------------------------------ */

export function DailyRevenueProfitChart({ data }: { data: DailyPoint[] }) {
  return (
    <ChartCard
      title="Faturamento e lucro diário"
      subtitle="Por dia operacional (turno da noite conta no dia em que começou)"
      empty={!data.some((d) => d.gross !== 0)}
      legend={[
        { label: 'Faturamento', color: C.blue },
        { label: 'Lucro operacional', color: C.green },
      ]}
      table={{ head: ['Dia', 'Faturamento', 'Lucro'], rows: data.map((d) => [d.label, brl(d.gross), brl(d.profit)]) }}
    >
      <BarChart data={data} barGap={2} barCategoryGap="20%">
        <CartesianGrid stroke={C.grid} vertical={false} />
        <XAxis dataKey="label" {...axisProps} minTickGap={12} />
        <YAxis {...axisProps} tickFormatter={brlShort} width={52} />
        <ReferenceLine y={0} stroke={C.axis} />
        <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} content={<DarkTooltip fmt={(_, v) => brl(v)} />} />
        <Bar dataKey="gross" name="Faturamento" fill={C.blue} radius={[4, 4, 0, 0]} maxBarSize={18} />
        <Bar dataKey="profit" name="Lucro" fill={C.green} radius={[4, 4, 0, 0]} maxBarSize={18} />
      </BarChart>
    </ChartCard>
  );
}

export function CumulativeProfitChart({ data }: { data: DailyPoint[] }) {
  return (
    <ChartCard
      title="Evolução do lucro acumulado"
      empty={!data.some((d) => d.profit !== 0)}
      table={{ head: ['Dia', 'Lucro do dia', 'Acumulado'], rows: data.map((d) => [d.label, brl(d.profit), brl(d.cumulativeProfit)]) }}
    >
      <AreaChart data={data}>
        <defs>
          <linearGradient id="gCum" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={C.green} stopOpacity={0.35} />
            <stop offset="100%" stopColor={C.green} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={C.grid} vertical={false} />
        <XAxis dataKey="label" {...axisProps} minTickGap={16} />
        <YAxis {...axisProps} tickFormatter={brlShort} width={52} />
        <Tooltip cursor={{ stroke: C.axis, strokeDasharray: '3 3' }} content={<DarkTooltip fmt={(_, v) => brl(v)} />} />
        <Area type="monotone" dataKey="cumulativeProfit" name="Acumulado" stroke={C.green} strokeWidth={2} fill="url(#gCum)" dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: '#14171c' }} />
      </AreaChart>
    </ChartCard>
  );
}

export function HourChart({ data }: { data: { label: string; count: number; revenue: number }[] }) {
  const trimmed = data.filter((d) => d.count > 0);
  const first = data.findIndex((d) => d.count > 0);
  const last = data.length - 1 - [...data].reverse().findIndex((d) => d.count > 0);
  const visible = first >= 0 ? data.slice(first, last + 1) : [];
  return (
    <ChartCard
      title="Corridas por horário"
      subtitle="Quantidade por hora em que a corrida aconteceu"
      empty={!trimmed.length}
      table={{ head: ['Hora', 'Corridas', 'Receita'], rows: trimmed.map((d) => [d.label, d.count, brl(d.revenue)]) }}
    >
      <BarChart data={visible}>
        <CartesianGrid stroke={C.grid} vertical={false} />
        <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" />
        <YAxis {...axisProps} allowDecimals={false} width={32} />
        <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} content={<DarkTooltip fmt={(_, v, p) => `${v} (${brl(p.revenue as number)})`} />} />
        <Bar dataKey="count" name="Corridas" fill={C.blue} radius={[4, 4, 0, 0]} maxBarSize={22} />
      </BarChart>
    </ChartCard>
  );
}

export function WeekdayChart({ data }: { data: { label: string; count: number; revenue: number; profit: number; workedDays: number; avgProfitPerWorkedDay: number }[] }) {
  return (
    <ChartCard
      title="Por dia da semana"
      subtitle="Lucro médio por dia trabalhado"
      empty={!data.some((d) => d.workedDays > 0)}
      table={{ head: ['Dia', 'Corridas', 'Dias trab.', 'Receita', 'Lucro médio/dia'], rows: data.map((d) => [d.label, d.count, d.workedDays, brl(d.revenue), brl(d.avgProfitPerWorkedDay)]) }}
    >
      <BarChart data={data}>
        <CartesianGrid stroke={C.grid} vertical={false} />
        <XAxis dataKey="label" {...axisProps} />
        <YAxis {...axisProps} tickFormatter={brlShort} width={52} />
        <ReferenceLine y={0} stroke={C.axis} />
        <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} content={<DarkTooltip fmt={(_, v, p) => `${brl(v)} · ${p.count} corridas`} />} />
        <Bar dataKey="avgProfitPerWorkedDay" name="Lucro médio" fill={C.green} radius={[4, 4, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ChartCard>
  );
}

/** Comparação de duas categorias com barras horizontais e rótulos diretos. */
export function SplitChart({ title, subtitle, data }: { title: string; subtitle?: string; data: { name: string; count: number; revenue: number }[] }) {
  const total = data.reduce((s, d) => s + d.revenue, 0);
  const colors = [C.blue, C.orange];
  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      empty={total === 0}
      height={110}
      table={{ head: ['Categoria', 'Corridas', 'Receita', '%'], rows: data.map((d) => [d.name, d.count, brl(d.revenue), total ? `${Math.round((d.revenue / total) * 100)}%` : '—']) }}
    >
      <BarChart data={data} layout="vertical" margin={{ left: 4, right: 118 }} barCategoryGap={10}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="name" {...axisProps} width={96} tick={{ fill: '#a3acb9', fontSize: 11.5 }} />
        <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} content={<DarkTooltip fmt={(_, v, p) => `${brl(v)} · ${p.count} corridas`} />} />
        <Bar dataKey="revenue" name="Receita" radius={[0, 4, 4, 0]} maxBarSize={26}>
          {data.map((_, i) => (
            <Cell key={i} fill={colors[i]} />
          ))}
          <LabelList
            dataKey="revenue"
            position="right"
            fill="#eef1f5"
            fontSize={11.5}
            formatter={(v: unknown) => `${brl(Number(v))} · ${total ? Math.round((Number(v) / total) * 100) : 0}%`}
          />
        </Bar>
      </BarChart>
    </ChartCard>
  );
}

export function FuelChart({ data }: { data: DailyPoint[] }) {
  return (
    <ChartCard
      title="Combustível por dia"
      subtitle="Dinheiro abastecido × combustível efetivamente consumido"
      empty={!data.some((d) => d.fuelPurchased || d.fuelCost)}
      legend={[
        { label: 'Abastecido (caixa)', color: C.blue },
        { label: 'Consumido (despesa)', color: C.red },
      ]}
      table={{ head: ['Dia', 'Abastecido', 'Consumido'], rows: data.map((d) => [d.label, brl(d.fuelPurchased), brl(d.fuelCost)]) }}
    >
      <BarChart data={data} barGap={2}>
        <CartesianGrid stroke={C.grid} vertical={false} />
        <XAxis dataKey="label" {...axisProps} minTickGap={12} />
        <YAxis {...axisProps} tickFormatter={brlShort} width={52} />
        <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} content={<DarkTooltip fmt={(_, v) => brl(v)} />} />
        <Bar dataKey="fuelPurchased" name="Abastecido" fill={C.blue} radius={[4, 4, 0, 0]} maxBarSize={18} />
        <Bar dataKey="fuelCost" name="Consumido" fill={C.red} radius={[4, 4, 0, 0]} maxBarSize={18} />
      </BarChart>
    </ChartCard>
  );
}

export function KmChart({ data }: { data: DailyPoint[] }) {
  return (
    <ChartCard
      title="Quilometragem por dia"
      empty={!data.some((d) => d.km > 0)}
      table={{ head: ['Dia', 'km'], rows: data.map((d) => [d.label, formatNumber(d.km, 1)]) }}
    >
      <BarChart data={data}>
        <CartesianGrid stroke={C.grid} vertical={false} />
        <XAxis dataKey="label" {...axisProps} minTickGap={12} />
        <YAxis {...axisProps} width={40} />
        <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} content={<DarkTooltip fmt={(_, v) => `${formatNumber(v, 1)} km`} />} />
        <Bar dataKey="km" name="km" fill={C.blue} radius={[4, 4, 0, 0]} maxBarSize={22} />
      </BarChart>
    </ChartCard>
  );
}
