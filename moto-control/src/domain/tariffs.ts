import type { RideType, Settings } from './types';
import { hourOf } from './dates';

export type TariffPeriod = 'normal' | 'madrugada';

type TariffSettings = Pick<
  Settings,
  'urbanDayCents' | 'btnDayCents' | 'urbanNightCents' | 'btnNightCents' | 'nightTariffEndHour'
> &
  Partial<Pick<Settings, 'destinations' | 'doubleTableAtNight' | 'guaritaSurchargeCents'>>;

/**
 * Determina o período tarifário pelo horário da corrida.
 * A partir de 00:00 (inclusive) até `nightTariffEndHour` (exclusive) aplica-se a tarifa da madrugada.
 */
export function tariffPeriod(time: string, settings: Pick<Settings, 'nightTariffEndHour'>): TariffPeriod {
  const h = hourOf(time);
  return h >= 0 && h < settings.nightTariffEndHour ? 'madrugada' : 'normal';
}

export interface FareOptions {
  /** Destino da tabela de preços. Quando informado, o preço da tabela substitui a tarifa fixa por tipo. */
  destinationId?: string | null;
  /** Corrida até a Guarita PA4: acrescenta o valor configurado. */
  guarita?: boolean;
}

/**
 * Tarifa sugerida (centavos) para o horário informado.
 * - Com destino da tabela: preço da tabela, dobrado na madrugada (se configurado).
 * - Sem destino: tarifa fixa por tipo (urbana/BTN), diurna ou da madrugada.
 * - Guarita PA4: + acréscimo fixo (não é dobrado).
 */
export function suggestedFare(type: RideType, time: string, settings: TariffSettings, opts: FareOptions = {}): number {
  const night = tariffPeriod(time, settings) === 'madrugada';
  const dest = opts.destinationId ? settings.destinations?.find((d) => d.id === opts.destinationId) : undefined;
  let base: number;
  if (dest) base = dest.priceCents * (night && (settings.doubleTableAtNight ?? true) ? 2 : 1);
  else if (type === 'urbana') base = night ? settings.urbanNightCents : settings.urbanDayCents;
  else base = night ? settings.btnNightCents : settings.btnDayCents;
  return base + (opts.guarita ? (settings.guaritaSurchargeCents ?? 0) : 0);
}
