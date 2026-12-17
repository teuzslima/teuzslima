import { Controller, useForm } from 'react-hook-form';
import type { Expense } from '../../domain/types';
import { MAINTENANCE_LABEL, OTHER_EXPENSE_LABEL } from '../../domain/defaults';
import { centsToInput, numberToInput, parseBRLToCents, parseDecimal } from '../../domain/money';
import { todayISO } from '../../domain/dates';
import { Button, Field, Input, Segmented, Select, Textarea } from '../../components/ui';

export interface ExpenseFormSubmit {
  kind: Expense['kind'];
  category: Expense['category'];
  date: string;
  valueCents: number;
  odometer: number | null;
  description?: string;
}

export function ExpenseForm({
  expense,
  defaultKind = 'manutencao',
  onSubmit,
  onCancel,
}: {
  expense?: Expense | null;
  defaultKind?: Expense['kind'];
  onSubmit: (v: ExpenseFormSubmit) => Promise<void>;
  onCancel: () => void;
}) {
  const { register, handleSubmit, control, watch, setValue, formState } = useForm({
    defaultValues: {
      kind: expense?.kind ?? defaultKind,
      category: expense?.category ?? (defaultKind === 'manutencao' ? 'oleo' : 'alimentacao'),
      date: expense?.date ?? todayISO(),
      value: expense ? centsToInput(expense.valueCents) : '',
      odometer: expense?.odometer != null ? numberToInput(expense.odometer) : '',
      description: expense?.description ?? '',
    },
  });
  const kind = watch('kind');
  const labels = kind === 'manutencao' ? MAINTENANCE_LABEL : OTHER_EXPENSE_LABEL;

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit((v) => {
        const odo = v.odometer.trim() ? parseDecimal(v.odometer) : null;
        return onSubmit({
          kind: v.kind,
          category: v.category as Expense['category'],
          date: v.date,
          valueCents: parseBRLToCents(v.value),
          odometer: odo != null && Number.isFinite(odo) ? odo : null,
          description: v.description.trim() || undefined,
        });
      })}
    >
      <Controller
        control={control}
        name="kind"
        render={({ field }) => (
          <Segmented
            value={field.value}
            onChange={(k) => {
              field.onChange(k);
              setValue('category', k === 'manutencao' ? 'oleo' : 'alimentacao');
            }}
            options={[
              { value: 'manutencao', label: 'Manutenção' },
              { value: 'outra', label: 'Outra despesa' },
            ]}
          />
        )}
      />
      {kind === 'manutencao' && (
        <p className="text-xs text-ink-3">
          Manutenções são pagas com a reserva já descontada do lucro (R$/km). Registrar aqui consome a provisão — o custo não é descontado duas vezes.
        </p>
      )}
      <Field label="Categoria">
        <Select {...register('category')}>
          {Object.entries(labels).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Valor" error={formState.errors.value?.message}>
        <Input prefix="R$" inputMode="decimal" className="text-lg font-semibold" {...register('value', { validate: (v) => parseBRLToCents(v) > 0 || 'Informe o valor' })} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Data">
          <Input type="date" {...register('date', { required: true })} />
        </Field>
        <Field label="Hodômetro" error={formState.errors.odometer?.message}>
          <Input inputMode="decimal" suffix="km" {...register('odometer', { validate: (v) => !v.trim() || parseDecimal(v) >= 0 || 'Inválido' })} />
        </Field>
      </div>
      <Field label="Descrição">
        <Textarea placeholder="Ex.: óleo 20W50 + filtro" {...register('description')} />
      </Field>
      <div className="grid grid-cols-[1fr_2fr] gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={formState.isSubmitting}>
          {expense ? 'Salvar alterações' : 'Registrar'}
        </Button>
      </div>
    </form>
  );
}
