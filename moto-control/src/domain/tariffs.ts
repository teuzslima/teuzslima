import type { RideType, Settings } from './types';
import { hourOf } from './dates';

export type TariffPeriod = 'normal' | 'madrugada';

/**
 * Determina o período tarifário pelo horário da corrida.
 * A partir de 00:00 (inclusive) até `nightTariffEndHour` (exclusive) aplica-se a tarifa da madrugada.
 */
export function tariffPeriod(time: string, settings: Pick<Settings, 'nightTariffEndHour'>): TariffPeriod {
  const h = hourOf(time);
  return h >= 0 && h < settings.nightTariffEndHour ? 'madrugada' : 'normal';
}

/** Tarifa sugerida (centavos) para o tipo e horário informados. */
export function suggestedFare(
  type: RideType,
  time: string,
  settings: Pick<
    Settings,
    'urbanDayCents' | 'btnDayCents' | 'urbanNightCents' | 'btnNightCents' | 'nightTariffEndHour'
  >,
): number {
  const night = tariffPeriod(time, settings) === 'madrugada';
  if (type === 'urbana') return night ? settings.urbanNightCents : settings.urbanDayCents;
  return night ? settings.btnNightCents : settings.btnDayCents;
}
