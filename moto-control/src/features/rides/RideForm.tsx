import { useEffect, useMemo, useRef } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { Moon, Sun } from 'lucide-react';
import type { Destination, PaymentMethod, Ride, RideType, Settings, Shift } from '../../domain/types';
import { typeForDestination } from '../../domain/destinations';
import { DestinationPicker } from './DestinationPicker';
import { suggestedFare, tariffPeriod } from '../../domain/tariffs';
import { centsToInput, formatBRL, numberToInput, parseBRLToCents, parseDecimal } from '../../domain/money';
import { formatDateBR, nowTime, todayISO } from '../../domain/dates';
import { SHIFT_TYPE_LABEL } from '../../domain/defaults';
import { isWithinShift } from '../../domain/shifts';
import { Button, Field, Input, Segmented, Select, Textarea } from '../../components/ui';

interface FormValues {
  date: string;
  time: string;
  type: RideType;
  value: string;
  km: string;
  payment: PaymentMethod;
  shiftId: string;
  notes: string;
  destinationId: string;
  guarita: boolean;
}

export interface RideFormSubmit {
  date: string;
  time: string;
  type: RideType;
  valueCents: number;
  suggestedCents: number;
  km: number | null;
  payment: PaymentMethod;
  shiftId: string | null;
  notes?: string;
  destinationId: string | null;
  destinationName: string | null;
  guarita: boolean;
}

export function RideForm({
  ride,
  settings,
  shifts,
  activeShift,
  frequent,
  onSubmit,
  onCancel,
}: {
  ride?: Ride | null;
  settings: Settings;
  shifts: Shift[];
  activeShift: Shift | null;
  frequent: Destination[];
  onSubmit: (v: RideFormSubmit) => Promise<void>;
  onCancel: () => void;
}) {
  const initialTime = ride?.time ?? nowTime();
  const initialType = ride?.type ?? 'urbana';
  const initialOpts = { destinationId: ride?.destinationId ?? null, guarita: ride?.guarita ?? false };
  const { register, handleSubmit, control, watch, setValue, formState } = useForm<FormValues>({
    defaultValues: {
      date: ride?.date ?? todayISO(),
      time: initialTime,
      type: initialType,
      value: centsToInput(ride?.valueCents ?? suggestedFare(initialType, initialTime, settings, initialOpts)),
      km: ride?.km != null ? numberToInput(ride.km) : '',
      payment: ride?.payment ?? settings.defaultPayment,
      shiftId: ride ? (ride.shiftId ?? '') : (activeShift?.id ?? ''),
      notes: ride?.notes ?? '',
      destinationId: ride?.destinationId ?? '',
      guarita: ride?.guarita ?? false,
    },
  });
  // Se o usuário editar o valor manualmente, não sobrescrever automaticamente.
  const manualValue = useRef(!!ride && ride.valueCents !== ride.suggestedCents);
  const [type, time, date, value, destinationId, guarita] = watch(['type', 'time', 'date', 'value', 'destinationId', 'guarita']);
  const suggested = suggestedFare(type, time || '12:00', settings, { destinationId: destinationId || null, guarita });
  const period = tariffPeriod(time || '12:00', settings);

  useEffect(() => {
    if (!manualValue.current) setValue('value', centsToInput(suggested));
  }, [suggested, setValue]);

  const shiftOptions = useMemo(() => {
    const sorted = [...shifts].sort((a, b) => (b.startDate + b.startTime).localeCompare(a.startDate + a.startTime));
    const list = sorted.slice(0, 15);
    if (ride?.shiftId && !list.some((s) => s.id === ride.shiftId)) {
      const s = shifts.find((x) => x.id === ride.shiftId);
      if (s) list.push(s);
    }
    return list;
  }, [shifts, ride]);

  const selectedShiftId = watch('shiftId');
  const selectedShift = shifts.find((s) => s.id === selectedShiftId);
  const outsideShift = selectedShift && date && time && !isWithinShift(selectedShift, date, time);

  const submit = handleSubmit(async (v) => {
    const cents = parseBRLToCents(v.value);
    const km = v.km.trim() ? parseDecimal(v.km) : null;
    await onSubmit({
      date: v.date,
      time: v.time,
      type: v.type,
      valueCents: cents,
      suggestedCents: suggested,
      km: km != null && Number.isFinite(km) ? km : null,
      payment: v.payment,
      shiftId: v.shiftId || null,
      notes: v.notes.trim() || undefined,
      destinationId: v.destinationId || null,
      destinationName: v.destinationId
        ? (settings.destinations.find((d) => d.id === v.destinationId)?.name ?? ride?.destinationName ?? null)
        : null,
      guarita: v.guarita,
    });
  });

  const valueCents = parseBRLToCents(value);

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Controller
        control={control}
        name="destinationId"
        render={({ field }) => (
          <Field group label="Destino (tabela de preços)">
            <DestinationPicker
              settings={settings}
              value={field.value}
              fallbackName={ride?.destinationName}
              frequent={frequent}
              night={period === 'madrugada'}
              onChange={(d) => {
                field.onChange(d?.id ?? '');
                if (d && typeForDestination(d.name)) setValue('type', 'btn');
              }}
            />
          </Field>
        )}
      />
      <label className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 px-3.5 py-3">
        <span className="text-sm">
          Guarita PA4 <span className="text-ink-3">(+{formatBRL(settings.guaritaSurchargeCents)})</span>
        </span>
        <input type="checkbox" className="h-5 w-5 accent-[#ff6502]" {...register('guarita')} />
      </label>

      <Controller
        control={control}
        name="type"
        render={({ field }) => (
          <Segmented
            size="lg"
            value={field.value}
            onChange={field.onChange}
            options={[
              { value: 'urbana', label: 'Urbana' },
              { value: 'btn', label: 'BTN / Longa' },
            ]}
          />
        )}
      />

      <Field
        label="Valor da corrida"
        error={formState.errors.value?.message}
        hint={
          <span className="inline-flex items-center gap-1.5">
            {period === 'madrugada' ? <Moon size={12} /> : <Sun size={12} />}
            Sugerido: {formatBRL(suggested)} ({destinationId ? 'tabela' : 'por tipo'}{period === 'madrugada' ? ', madrugada ×2' : ''}{guarita ? ', + guarita' : ''})
            {manualValue.current && valueCents !== suggested && (
              <button
                type="button"
                className="ml-1 font-semibold text-brand"
                onClick={() => {
                  manualValue.current = false;
                  setValue('value', centsToInput(suggested));
                }}
              >
                usar sugerido
              </button>
            )}
          </span>
        }
      >
        <Input
          prefix="R$"
          inputMode="decimal"
          className="text-xl font-semibold"
          {...register('value', {
            validate: (v) => (parseBRLToCents(v) > 0 ? true : 'Informe um valor válido'),
            onChange: () => {
              manualValue.current = true;
            },
          })}
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Data" error={formState.errors.date?.message}>
          <Input type="date" {...register('date', { required: 'Informe a data' })} />
        </Field>
        <Field label="Horário" error={formState.errors.time?.message}>
          <Input type="time" {...register('time', { required: 'Informe o horário' })} />
        </Field>
      </div>

      <Controller
        control={control}
        name="payment"
        render={({ field }) => (
          <Field group label="Pagamento">
            <Segmented
              value={field.value}
              onChange={field.onChange}
              options={[
                { value: 'dinheiro', label: 'Dinheiro' },
                { value: 'pix', label: 'Pix' },
                { value: 'outro', label: 'Outro' },
              ]}
            />
          </Field>
        )}
      />

      <div className="grid grid-cols-2 gap-3">
        <Field label="Distância (opcional)" error={formState.errors.km?.message}>
          <Input
            inputMode="decimal"
            suffix="km"
            placeholder="—"
            {...register('km', {
              validate: (v) => !v.trim() || (Number.isFinite(parseDecimal(v)) && parseDecimal(v) >= 0) || 'Distância inválida',
            })}
          />
        </Field>
        <Field label="Turno">
          <Select {...register('shiftId')}>
            <option value="">Sem turno</option>
            {shiftOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.status === 'ativo' ? '● Ativo · ' : ''}
                {SHIFT_TYPE_LABEL[s.type]} {formatDateBR(s.startDate).slice(0, 5)} {s.startTime}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {outsideShift && <p className="-mt-2 text-xs text-warn">Atenção: o horário da corrida está fora do intervalo deste turno.</p>}

      <Field label="Observações">
        <Textarea placeholder="Opcional" {...register('notes')} />
      </Field>

      <div className="grid grid-cols-[1fr_2fr] gap-2 pt-1">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" variant="income" disabled={formState.isSubmitting}>
          {ride ? 'Salvar alterações' : `Registrar ${Number.isFinite(valueCents) && valueCents > 0 ? formatBRL(valueCents) : ''}`}
        </Button>
      </div>
    </form>
  );
}
