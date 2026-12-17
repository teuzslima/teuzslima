import type { Destination } from './types';

/**
 * Tabela de preços da Central Moto Táxi (Paulo Afonso/BA) — "tabela atualizada 2026".
 * Valores diurnos em centavos. Editável em Ajustes.
 * Regra da tabela: corrida de bairros para a Guarita PA4 aumenta R$ 1,00.
 */
const RAW: [string, number][] = [
  ['Abel Barbosa', 800], ['Arrasta Pé', 4700], ['B. Prainha', 850], ['B. PA 4', 1600],
  ['Barroca', 1150], ['Barragem Leste', 4100], ['B. Rodoviário', 1700], ['B. Três Lagoas', 1500],
  ['Benone', 1400], ['Belvedere', 800], ['Boa Esperança', 1300], ['BNH', 800],
  ['BTN 1', 1300], ['BTN 2', 1400], ['BTN 3', 1500], ['Caminhos dos Lagos', 800],
  ['Cacique', 1900], ['Casquetinho', 800], ['Capuchu', 800], ['Centro', 700],
  ['Centenário', 850], ['Centenário p/ Jardim Bahia', 1050], ['Chácara Regina', 900], ['Chácara Dimas', 1700],
  ['CHESF', 700], ['Clériston Andrade', 850], ['Clube dos Velhinhos', 800], ['CPA / IFBA', 800],
  ['Cond. Vila das Palmeiras', 1200], ['Delegacia BTN', 1300], ['Dentran', 850], ['DRN', 1800],
  ['Fazenda CHESF', 850], ['Netuno', 1800], ['Jardim Aeroporto', 900], ['Jardim Bahia', 850],
  ['Balança', 1300], ['Condomínio Celidone', 1600], ['Cond. Paraíso das Águas', 1050], ['Malhada Grande', 4000],
  ['Jardim Cordeiro', 2700], ['Condomínio Josefino', 1600], ['Ludovico', 1800], ['Marina França', 1600],
  ['Moxotó Bahia', 1050], ['Nova Glória', 1800], ['O Boi e a Cobra', 700], ['Parque Aquático', 1200],
  ['Parque de Exposição', 850], ['P. Socorro / Vila Nobre', 800], ['P. Socorro p/ Centenário', 850], ['Pedra Comprida', 1150],
  ['Povoado São José', 5900], ['Ponte Metálica', 1800], ['Condomínio Don Mario Zaneta', 1600], ['Piscicultura', 1800],
  ['Prainha Centro', 900], ['Prainha Ayrton Senna', 850], ['Prainha Candeeiro', 1200], ['Presídio', 1600],
  ['PCTRAN', 800], ['Reciclagem', 1400], ['Rio do Sal', 2800], ['Rodoviária', 700],
  ['Rodoviária p/ Vila Nobre', 800], ['Santa Inês', 1300], ['Sal Torrado', 850], ['Senhor do Bonfim', 850],
  ['Siriema 1 e 2', 900], ['Siriema 3', 950], ['Paloma', 1400], ['Vala Me Deus', 3400],
  ['Verdinho', 800], ['Verde Perto', 1000], ['Vila Militar', 700], ['Vila Nobre', 700],
  ['Vila Corró', 800], ['Vila Matias', 1700], ['Posto Novo Tempo', 1700], ['Posto Ilha BA 210', 1800],
];

function slug(s: string) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export const DEFAULT_DESTINATIONS: Destination[] = RAW.map(([name, priceCents]) => ({ id: slug(name), name, priceCents }));

/** Normaliza texto para busca sem acentos. */
export function normalizeSearch(s: string) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export function searchDestinations(list: Destination[], term: string, limit = 8): Destination[] {
  const t = normalizeSearch(term);
  if (!t) return [];
  const starts: Destination[] = [];
  const contains: Destination[] = [];
  for (const d of list) {
    const n = normalizeSearch(d.name);
    if (n.startsWith(t) || n.split(/[\s/.]+/).some((w) => w.startsWith(t))) starts.push(d);
    else if (n.includes(t)) contains.push(d);
  }
  return [...starts, ...contains].slice(0, limit);
}

/** Destinos com "BTN" no nome são sugeridos como corrida BTN/longa. */
export function typeForDestination(name: string): 'btn' | null {
  return /\bbtn\b/i.test(name) ? 'btn' : null;
}

export function newDestinationId(name: string) {
  return `${slug(name) || 'destino'}-${Math.random().toString(36).slice(2, 6)}`;
}
