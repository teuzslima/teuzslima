import { useRef } from 'react';
import { Controller, useForm } from 'react-hook-form';
import type { FuelFillType, FuelRecord } from '../../domain/types';
import { formatBRL, formatLiters, formatPricePerLiter, numberToInput, parseBRLToCents, parseDecimal, centsToInput } from '../../domain/money';
import { nowTime, todayISO } from '../../domain/dates';
import { Button, Field, Input, Segmented, Textarea } from '../../components/ui';

interface FormValues {
  date: string;
  time: string;
  total: string;
  price: string;
  liters: string;
  odometer: string;
  fillType: FuelFillType;
  notes: string;
}

export interface FuelFormSubmit {
  date: string;
  time: string;
  totalCents: number;
  liters: number;
  pricePerLiterCents: number;
  odometer: number | null;
  fillType: FuelFillType;
  notes?: string;
}

function priceToInput(cents: number) {
  return (cents / 100).toFixed(3).replace('.', ',');
}

export function FuelForm({
  record,
  lastPriceCents,
  suggestedOdometer,
  onSubmit,
  onCancel,
}: {
  record?: FuelRecord | null;
  lastPriceCents: number;
  suggestedOdometer: number | null;
  onSubmit: (v: FuelFormSubmit) => Promise<void>;
  onCancel: () => void;
}) {
  const { register, handleSubmit, control, watch, setValue, formState, getValues } = useForm<FormValues>({
    defaultValues: {
      date: record?.date ?? todayISO(),
      time: record?.time ?? nowTime(),
      total: record ? centsToInput(record.totalCents) : '',
      price: priceToInput(record?.pricePerLiterCents ?? lastPriceCents),
      liters: record ? numberToInput(record.liters, 3) : '',
      odometer: record?.odometer != null ? numberToInput(record.odometer) : '',
      fillType: record?.fillType ?? 'completo',
      notes: record?.notes ?? '',
    },
  });
  /** Último campo editado entre litros e preço decide qual é calculado. */
  const derived = useRef<'liters' | 'price'>('liters');

  const recompute = () => {
    const t = parseBRLToCents(getValues('total'));
    if (!(t > 0)) return;
    if (derived.current === 'liters') {
      const p = parseDecimal(getValues('price')) * 100;
      if (p > 0) setValue('liters', numberToInput(t / p, 3));
    } else {
      const l = parseDecimal(getValues('liters'));
      if (l > 0) setValue('price', priceToInput(t / l));
    }
  };

  const [total, price, liters] = watch(['total', 'price', 'liters']);
  const t = parseBRLToCents(total);
  const p = parseDecimal(price) * 100;
  const l = parseDecimal(liters);

  const submit = handleSubmit(async (v) => {
    const totalCents = parseBRLToCents(v.total);
    const lit = parseDecimal(v.liters);
    const pr = parseDecimal(v.price) * 100;
    const odo = v.odometer.trim() ? parseDecimal(v.odometer) : null;
    await onSubmit({
      date: v.date,
      time: v.time,
      totalCents,
      liters: Math.round(lit * 1000) / 1000,
      pricePerLiterCents: Math.round(pr * 10) / 10,
      odometer: odo != null && Number.isFinite(odo) ? odo : null,
      fillType: v.fillType,
      notes: v.notes.trim() || undefined,
    });
  });

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Controller
        control={control}
        name="fillType"
        render={({ field }) => (
          <Field group label="Tipo de abastecimento" hint={field.value === 'completo' ? 'Tanque cheio: usado para calcular o consumo real.' : 'Parcial: entra no estoque e no financeiro, mas não gera média de consumo.'}>
            <Segmented
              size="lg"
              value={field.value}
              onChange={field.onChange}
              options={[
                { value: 'completo', label: 'Completo (tanque cheio)' },
                { value: 'parcial', label: 'Parcial' },
              ]}
            />
          </Field>
        )}
      />

      <Field label="Valor pago" error={formState.errors.total?.message}>
        <Input
          prefix="R$"
          inputMode="decimal"
          className="text-xl font-semibold"
          placeholder="0,00"
          autoFocus={!record}
          {...register('total', {
            validate: (v) => parseBRLToCents(v) > 0 || 'Informe o valor pago',
            onChange: recompute,
          })}
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Preço por litro" error={formState.errors.price?.message}>
          <Input
            prefix="R$"
            inputMode="decimal"
            {...register('price', {
              validate: (v) => parseDecimal(v) > 0 || 'Preço inválido',
              onChange: () => {
                derived.current = 'liters';
                recompute();
              },
            })}
          />
        </Field>
        <Field label="Litros" error={formState.errors.liters?.message}>
          <Input
            inputMode="decimal"
            suffix="L"
            {...register('liters', {
              validate: (v) => parseDecimal(v) > 0 || 'Litros inválidos',
              onChange: () => {
                derived.current = 'price';
                recompute();
              },
            })}
          />
        </Field>
      </div>
      {t > 0 && l > 0 && p > 0 && (
        <p className="-mt-2 text-xs text-ink-3">
          {formatLiters(l)} × {formatPricePerLiter(p)} = {formatBRL(Math.round(l * p))}
          {Math.abs(l * p - t) > 5 && <span className="text-warn"> (diferente do valor pago — confira)</span>}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Data">
          <Input type="date" {...register('date', { required: true })} />
        </Field>
        <Field label="Horário">
          <Input type="time" {...register('time', { required: true })} />
        </Field>
      </div>

      <Field
        label="Hodômetro"
        hint={suggestedOdometer != null ? `Última leitura conhecida: ${numberToInput(suggestedOdometer)} km` : 'Necessário para calcular o consumo real.'}
        error={formState.errors.odometer?.message}
      >
        <Input
          inputMode="decimal"
          suffix="km"
          placeholder="Ex.: 12345"
          {...register('odometer', {
            validate: (v) => !v.trim() || parseDecimal(v) >= 0 || 'Hodômetro inválido',
          })}
        />
      </Field>

      <Field label="Observações">
        <Textarea placeholder="Posto, etc." {...register('notes')} />
      </Field>

      <div className="grid grid-cols-[1fr_2fr] gap-2 pt-1">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={formState.isSubmitting}>
          {record ? 'Salvar alterações' : 'Registrar abastecimento'}
        </Button>
      </div>
    </form>
  );
}
