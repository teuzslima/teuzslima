/**
 * Aparência do boneco: dados puros, sincronizados entre jogadores (M2) e salvos no perfil.
 * O visual em si é montado no cliente (client/src/entities/Character.ts).
 */

export const PELES = ['#f6d3b3', '#e8b48a', '#c98c5e', '#a26a42', '#7a4a2c', '#5a3520'] as const;
export const CABELOS = ['#1d1410', '#3b2416', '#6b3f1f', '#c7923e', '#e5d08a', '#9aa0a6', '#d94f70', '#4fa3d9'] as const;
export const CAMISAS = ['#ffd43b', '#4dabf7', '#ff6b6b', '#51cf66', '#ffffff', '#f783ac', '#ff922b', '#845ef7', '#1c7ed6', '#2b2d42'] as const;
export const CALCAS = ['#364fc7', '#212529', '#e9ecef', '#5c940d', '#a61e4d', '#495057', '#c19a6b'] as const;
export const TENIS = ['#ffffff', '#fa5252', '#212529', '#fab005', '#15aabf'] as const;

export const ESTILOS_CABELO = ['curto', 'cacheado', 'black', 'rabo', 'careca'] as const;
export const ROUPAS = ['camiseta', 'regata', 'listrada', 'time'] as const;
export const CHAPEUS = ['bone', 'palha'] as const;
export const PELOS = ['bigode', 'barba', 'cavanhaque'] as const;

export interface Aparencia {
  pele: string;
  cabelo: string;
  estiloCabelo: (typeof ESTILOS_CABELO)[number];
  camisa: string;
  /** Cor de detalhe: listras, número da camisa de time, boné, gola. */
  cor2: string;
  roupa: (typeof ROUPAS)[number];
  /** Número da camisa de time (fictício, sem escudo). */
  numero: number;
  calca: string;
  bermuda: boolean;
  tenis: string;
  chinelo: boolean;
  chapeu: null | (typeof CHAPEUS)[number];
  oculos: boolean;
  pelos: null | (typeof PELOS)[number];
  panca: boolean;
}

export function aparenciaAleatoria(r: () => number = Math.random): Aparencia {
  const pick = <T,>(a: readonly T[]): T => a[Math.floor(r() * a.length)];
  const camisa = pick(CAMISAS);
  let cor2 = pick(CAMISAS);
  if (cor2 === camisa) cor2 = camisa === '#ffffff' ? '#2b2d42' : '#ffffff';
  const estiloCabelo = pick(ESTILOS_CABELO);
  return {
    pele: pick(PELES),
    cabelo: pick(CABELOS),
    estiloCabelo,
    camisa,
    cor2,
    roupa: pick(ROUPAS),
    numero: pick([7, 9, 10, 11, 13, 22, 99]),
    calca: pick(CALCAS),
    bermuda: r() < 0.5,
    tenis: pick(TENIS),
    chinelo: r() < 0.35,
    chapeu: r() < 0.3 ? pick(CHAPEUS) : null,
    oculos: r() < 0.25,
    pelos: r() < 0.4 ? pick(PELOS) : null,
    panca: r() < 0.3,
  };
}

const COR = /^#[0-9a-f]{6}$/i;

/** Valida uma aparência vinda da rede; devolve null se algo estiver fora do esperado. */
export function validarAparencia(x: unknown): Aparencia | null {
  if (!x || typeof x !== 'object') return null;
  const a = x as Record<string, unknown>;
  const cor = (k: string) => typeof a[k] === 'string' && COR.test(a[k] as string);
  const em = <T,>(k: string, lista: readonly T[], nulo = false) => (nulo && a[k] === null) || lista.includes(a[k] as T);
  const bool = (k: string) => typeof a[k] === 'boolean';
  const ok =
    ['pele', 'cabelo', 'camisa', 'cor2', 'calca', 'tenis'].every(cor) &&
    em('estiloCabelo', ESTILOS_CABELO) &&
    em('roupa', ROUPAS) &&
    em('chapeu', CHAPEUS, true) &&
    em('pelos', PELOS, true) &&
    ['bermuda', 'chinelo', 'oculos', 'panca'].every(bool) &&
    Number.isInteger(a.numero) &&
    (a.numero as number) >= 0 &&
    (a.numero as number) <= 99;
  if (!ok) return null;
  const { pele, cabelo, estiloCabelo, camisa, cor2, roupa, numero, calca, bermuda, tenis, chinelo, chapeu, oculos, pelos, panca } = a as unknown as Aparencia;
  return { pele, cabelo, estiloCabelo, camisa, cor2, roupa, numero, calca, bermuda, tenis, chinelo, chapeu, oculos, pelos, panca };
}
