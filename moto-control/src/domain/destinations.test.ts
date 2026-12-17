import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from './defaults';
import { DEFAULT_DESTINATIONS, searchDestinations, typeForDestination } from './destinations';
import { suggestedFare } from './tariffs';

const S = DEFAULT_SETTINGS;

describe('Tabela de preços da Central Moto Táxi', () => {
  it('tem os 80 destinos da tabela, com ids únicos', () => {
    expect(DEFAULT_DESTINATIONS).toHaveLength(80);
    expect(new Set(DEFAULT_DESTINATIONS.map((d) => d.id)).size).toBe(80);
  });
  it('confere valores da tabela', () => {
    const price = (id: string) => DEFAULT_DESTINATIONS.find((d) => d.id === id)?.priceCents;
    expect(price('centro')).toBe(700);
    expect(price('povoado-sao-jose')).toBe(5900);
    expect(price('siriema-3')).toBe(950);
    expect(price('btn-1')).toBe(1300);
  });
  it('de dia usa o preço da tabela; após 00:00 dobra', () => {
    expect(suggestedFare('urbana', '20:00', S, { destinationId: 'centro' })).toBe(700);
    expect(suggestedFare('urbana', '00:15', S, { destinationId: 'centro' })).toBe(1400);
    expect(suggestedFare('urbana', '06:00', S, { destinationId: 'centro' })).toBe(700);
  });
  it('dobra pode ser desligada', () => {
    expect(suggestedFare('urbana', '01:00', { ...S, doubleTableAtNight: false }, { destinationId: 'centro' })).toBe(700);
  });
  it('Guarita PA4 acrescenta R$ 1,00 sem dobrar o acréscimo', () => {
    expect(suggestedFare('urbana', '10:00', S, { destinationId: 'centro', guarita: true })).toBe(800);
    expect(suggestedFare('urbana', '01:00', S, { destinationId: 'centro', guarita: true })).toBe(1500);
  });
  it('sem destino continua usando a tarifa por tipo', () => {
    expect(suggestedFare('urbana', '10:00', S)).toBe(600);
    expect(suggestedFare('btn', '01:00', S)).toBe(2400);
    expect(suggestedFare('btn', '01:00', S, { destinationId: 'inexistente' })).toBe(2400);
  });
  it('busca ignora acentos e maiúsculas', () => {
    expect(searchDestinations(DEFAULT_DESTINATIONS, 'rodoviaria')[0].name).toBe('Rodoviária');
    expect(searchDestinations(DEFAULT_DESTINATIONS, 'btn').map((d) => d.name)).toContain('BTN 2');
    expect(searchDestinations(DEFAULT_DESTINATIONS, 'xyz')).toHaveLength(0);
  });
  it('destinos BTN sugerem tipo BTN', () => {
    expect(typeForDestination('BTN 3')).toBe('btn');
    expect(typeForDestination('Delegacia BTN')).toBe('btn');
    expect(typeForDestination('Centro')).toBeNull();
  });
});
