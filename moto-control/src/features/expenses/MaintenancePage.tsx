import { useMemo, useState } from 'react';
import { ArrowLeft, Plus, Receipt, Trash2, Wrench } from 'lucide-react';
import { useActions, useData } from '../actions';
import { AlertBox, Badge, Button, Card, EmptyState, IconButton, Page, ProgressBar, Row, SectionTitle, Segmented } from '../../components/ui';
import { reserveBalance } from '../../domain/finance';
import { maintenanceStatus } from '../../domain/alerts';
import { lastKnownOdometer } from '../../domain/shifts';
import { expenseCategoryLabel } from '../../domain/defaults';
import { formatBRL, formatKm, formatNumber, formatPerKm } from '../../domain/money';
import { formatDateBR } from '../../domain/dates';
import { navigate } from '../../lib/router';

export function MaintenancePage() {
  const d = useData();
  const a = useActions();
  const [tab, setTab] = useState<'manutencao' | 'outra'>('manutencao');
  const rb = reserveBalance(d.analysis, d.expenses);
  const odo = lastKnownOdometer(d.shifts, d.fuel);
  const status = maintenanceStatus(d.settings, d.expenses, odo);
  const list = useMemo(
    () => d.expenses.filter((e) => e.kind === tab).sort((x, y) => y.date.localeCompare(x.date) || y.createdAt.localeCompare(x.createdAt)),
    [d.expenses, tab],
  );
  const totalOther = d.expenses.filter((e) => e.kind === 'outra').reduce((s, e) => s + e.valueCents, 0);

  return (
    <Page
      title="Manutenção"
      subtitle="Provisão, serviços realizados e outras despesas"
      action={
        <div className="flex gap-2">
          <IconButton icon={ArrowLeft} label="Voltar" onClick={() => navigate('inicio')} />
          <Button size="sm" icon={Plus} onClick={() => a.openExpense(null, tab)}>
            Registrar
          </Button>
        </div>
      }
    >
      <Card>
        <p className="text-sm font-semibold">Reserva de manutenção</p>
        <p className={`mt-1 text-3xl font-bold tabular ${rb.balanceCents >= 0 ? 'text-warn' : 'text-expense'}`}>{formatBRL(rb.balanceCents)}</p>
        <div className="mt-2">
          <Row label={`Provisionado (${formatPerKm(d.settings.maintenanceReservePerKmCents)}/km)`} value={formatBRL(rb.accumulatedCents)} />
          <Row label="Manutenções pagas" value={`− ${formatBRL(rb.paidCents)}`} tone="expense" />
          <Row label="Saldo da provisão" value={formatBRL(rb.balanceCents)} strong tone={rb.balanceCents >= 0 ? 'income' : 'expense'} />
        </div>
        <p className="mt-2 text-xs text-ink-3">
          A reserva já é descontada do lucro operacional a cada km. Pagamentos de manutenção usam essa provisão e não reduzem o lucro de novo.
        </p>
      </Card>
      {rb.balanceCents < 0 && (
        <AlertBox level="aviso" title="Manutenção acima da provisão" detail={`Os gastos superam a reserva em ${formatBRL(-rb.balanceCents)}. Considere aumentar a reserva por km nas configurações.`} />
      )}

      <SectionTitle>Próximas manutenções {odo != null && <span className="normal-case tracking-normal">· hodômetro {formatNumber(odo, 0)} km</span>}</SectionTitle>
      <Card className="space-y-3">
        {status.length === 0 && <p className="text-sm text-ink-3">Nenhum intervalo configurado.</p>}
        {status.map((m) => (
          <div key={m.category}>
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">{m.label}</span>
              {m.state === 'sem_registro' ? (
                <Badge>sem registro</Badge>
              ) : m.state === 'vencido' ? (
                <Badge tone="expense">vencida</Badge>
              ) : m.state === 'proximo' ? (
                <Badge tone="warn">faltam {formatKm(m.remainingKm, 0)}</Badge>
              ) : (
                <span className="text-xs text-ink-3 tabular">faltam {formatKm(m.remainingKm, 0)}</span>
              )}
            </div>
            {m.kmSince != null && (
              <div className="mt-1.5">
                <ProgressBar ratio={m.kmSince / m.everyKm} tone={m.state === 'vencido' ? 'expense' : m.state === 'proximo' ? 'warn' : 'info'} />
              </div>
            )}
            <p className="mt-1 text-[11.5px] text-ink-3">
              A cada {formatKm(m.everyKm, 0)}
              {m.lastDate ? ` · última em ${formatDateBR(m.lastDate)} (${formatNumber(m.lastOdometer, 0)} km)` : ' · registre a última com hodômetro para ativar o alerta'}
            </p>
          </div>
        ))}
      </Card>

      <Segmented value={tab} onChange={setTab} options={[{ value: 'manutencao', label: 'Manutenções' }, { value: 'outra', label: `Outras despesas` }]} />
      {tab === 'outra' && (
        <p className="px-1 text-xs text-ink-3">
          Total de despesas adicionais: <span className="font-semibold text-expense">{formatBRL(totalOther)}</span>. Elas são descontadas no “lucro após despesas”, separado do lucro operacional.
        </p>
      )}
      {list.length === 0 ? (
        <EmptyState icon={tab === 'manutencao' ? Wrench : Receipt} title="Nada registrado" action={<Button onClick={() => a.openExpense(null, tab)}>Registrar</Button>} />
      ) : (
        <Card className="divide-y divide-line/60 p-0">
          {list.map((e) => (
            <div key={e.id} className="flex items-center gap-3 px-4 py-3">
              <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => a.openExpense(e)}>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-expense-soft text-expense">
                  {e.kind === 'manutencao' ? <Wrench size={17} /> : <Receipt size={17} />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-medium">{expenseCategoryLabel(e.category)}</p>
                  <p className="truncate text-xs text-ink-3">
                    {formatDateBR(e.date)}
                    {e.odometer != null ? ` · ${formatNumber(e.odometer, 0)} km` : ''}
                    {e.description ? ` · ${e.description}` : ''}
                  </p>
                </div>
                <span className="font-semibold tabular text-expense">{formatBRL(e.valueCents)}</span>
              </button>
              <IconButton icon={Trash2} label="Excluir despesa" className="h-9 w-9 text-ink-3" onClick={() => a.deleteExpense(e)} />
            </div>
          ))}
        </Card>
      )}
    </Page>
  );
}
