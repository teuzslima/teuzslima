/**
 * Layout do bairro (inspirado na Farolândia, Aracaju), em dados puros.
 * Eixos: X = leste, Z = sul (convenção do Three.js). Unidade: metro.
 *
 *            z=-30  ┌──────────────── muro ───────────────┐
 *                   │ casas  Mercadinho │ Bar   Xê   casa │
 *            z=-7   ├─────── calçada ───┼──── calçada ────┤
 *            z= 0   │═════ Avenida ═════╬═════════════════│
 *            z= 7   ├─────── calçada ───┼──── calçada ────┤
 *                   │ Posto    Pensão   │ Praça do Farol  │
 *            z=30   └─────────────────────────────────────┘
 *                 x=-50                x=0               x=50
 */

export type Frente = 'N' | 'S' | 'L' | 'O';

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export type TipoPredio = 'casa' | 'bar' | 'mercadinho' | 'pensao' | 'base_gcm' | 'casa_show' | 'posto';

export interface Predio extends Rect {
  id: string;
  tipo: TipoPredio;
  nome: string;
  h: number;
  frente: Frente;
  cor: string;
}

export type TipoProp =
  | 'garrafa'
  | 'cone'
  | 'cadeira_plastico'
  | 'mesa_plastico'
  | 'caixa_cerveja'
  | 'lixeira'
  | 'viatura';

export interface PropSpawn {
  tipo: TipoProp;
  x: number;
  z: number;
  /** Altura da base (0 = asfalto). */
  y: number;
  rotY: number;
  /** Rotação extra para objetos já tombados (ex.: viatura virada). */
  tombado?: 'lado' | 'capotado';
}

export interface Poste {
  x: number;
  z: number;
}

export const LIMITES: Rect = { x0: -50, x1: 50, z0: -30, z1: 30 };
export const RUA_MEIA_LARGURA = 4;
export const CALCADA_FIM = 7;
export const CALCADA_ALTURA = 0.15;

export const PREDIOS: Predio[] = [
  // Quadra nordeste
  { id: 'bar', tipo: 'bar', nome: 'Bar do Sêo Zé', x0: 9, x1: 25, z0: -24, z1: -11, h: 4.2, frente: 'S', cor: '#e8b04a' },
  // Casa de show em frente ao farol (paredão rosa, ripado preto em cima)
  { id: 'xe', tipo: 'casa_show', nome: 'Xê Music Bar', x0: 27.5, x1: 41, z0: -21, z1: -8, h: 4.6, frente: 'S', cor: '#d9727d' },
  { id: 'casa_02', tipo: 'casa', nome: 'Casa 02', x0: 43, x1: 49, z0: -17, z1: -8, h: 3.4, frente: 'S', cor: '#f29bb5' },
  // Quadra noroeste
  { id: 'mercadinho', tipo: 'mercadinho', nome: 'Mercadinho Arretado', x0: -22, x1: -9, z0: -20, z1: -8, h: 4, frente: 'S', cor: '#f4e27a' },
  { id: 'casa_03', tipo: 'casa', nome: 'Casa 03', x0: -32, x1: -24, z0: -17, z1: -8, h: 3.4, frente: 'S', cor: '#a9c6f5' },
  { id: 'casa_04', tipo: 'casa', nome: 'Casa 04', x0: -42, x1: -34, z0: -17, z1: -8, h: 3.4, frente: 'S', cor: '#f5b27a' },
  { id: 'casa_05', tipo: 'casa', nome: 'Casa 05', x0: -49, x1: -44, z0: -15, z1: -8, h: 3.2, frente: 'S', cor: '#c3a6f0' },
  // Quadra sudoeste
  { id: 'pensao', tipo: 'pensao', nome: 'Pensão Dona Ciça', x0: -22, x1: -9, z0: 8, z1: 20, h: 6.6, frente: 'N', cor: '#9ed99a' },
  // Posto de gasolina (lote aberto: cobertura com bombas na frente, conveniência no fundo)
  { id: 'posto', tipo: 'posto', nome: 'Posto Pelox', x0: -43, x1: -24, z0: 8, z1: 25, h: 5.4, frente: 'N', cor: '#f8f9fa' },
  { id: 'casa_08', tipo: 'casa', nome: 'Casa 08', x0: -49, x1: -44, z0: 8, z1: 15, h: 3.2, frente: 'N', cor: '#f0a0a0' },
  // Quadra sudeste
  { id: 'base_gcm', tipo: 'base_gcm', nome: 'Base da Guarda Municipal', x0: 39, x1: 49, z0: 8, z1: 19, h: 3.8, frente: 'N', cor: '#c9d3df' },
  { id: 'casa_09', tipo: 'casa', nome: 'Casa 09', x0: 40, x1: 49, z0: 21, z1: 29, h: 3.4, frente: 'O', cor: '#e6c3f2' },
];

/** Área externa coberta do bar (mesas de plástico na calçada). */
export const BAR_AREA_EXTERNA: Rect = { x0: 9, x1: 25, z0: -11, z1: -7 };

export const PRACA: Rect = { x0: 9, x1: 37, z0: 9, z1: 28 };
export const PRACA_NOME = 'Praça do Farol';
/** O farol da Farolândia, no meio da praça, de frente para o Xê Music Bar. */
export const FAROL = { x: 31, z: 17.5, raioBase: 4.2, altura: 25.5 };
/** Pérgola vermelha da praça. */
export const PERGOLA = { x: 15.5, z: 21.5 };
export const CHURRASQUINHO = { x: 12.5, z: 10.8 };
/** Partes do posto: cobertura das bombas, ilhas de bombas, conveniência e totem de preços. */
export const POSTO = {
  cobertura: { x0: -40.5, x1: -26.5, z0: 9.2, z1: 16.2, h: 5.2 },
  ilhas: [
    { x: -36.5, z: 12.7 },
    { x: -30.5, z: 12.7 },
  ],
  conveniencia: { x0: -42.5, x1: -31, z0: 18.5, z1: 24.5, h: 3.8 },
  totem: { x: -25.6, z: 8.8 },
};
export const PONTO_ONIBUS = { x: 30, z: 5.6 };

export const SPAWN_PADRAO = { x: 17, y: CALCADA_ALTURA, z: -5.4 };

/** Postes alternando de lado; os fios ligam um ao próximo (bagunça de fio bem brasileira). */
export const POSTES: Poste[] = (() => {
  const out: Poste[] = [];
  const xs = [-44, -33, -22, -11, 11, 22, 33, 44];
  xs.forEach((x, i) => out.push({ x, z: i % 2 === 0 ? -6.4 : 6.4 }));
  const zs = [-25, -15, 15, 25];
  zs.forEach((z, i) => out.push({ x: i % 2 === 0 ? 6.4 : -6.4, z }));
  return out;
})();

/** PRNG determinístico (mulberry32): todo mundo gera o mesmo bairro. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dentro(r: Rect, x: number, z: number, margem = 0): boolean {
  return x > r.x0 - margem && x < r.x1 + margem && z > r.z0 - margem && z < r.z1 + margem;
}

export function sobrepoe(a: Rect, b: Rect): boolean {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
}

/** Altura do chão (asfalto ou calçada/quadra) num ponto. */
export function alturaChao(x: number, z: number): number {
  const naRua = Math.abs(z) < RUA_MEIA_LARGURA || Math.abs(x) < RUA_MEIA_LARGURA;
  return naRua ? 0 : CALCADA_ALTURA;
}

export const PROPS: PropSpawn[] = (() => {
  const r = rng(1957);
  const out: PropSpawn[] = [];
  const add = (tipo: TipoProp, x: number, z: number, rotY = r() * Math.PI * 2, tombado?: PropSpawn['tombado']) =>
    out.push({ tipo, x, z, y: alturaChao(x, z), rotY, tombado });

  // Mesas de plástico com cadeiras na área externa do bar (a de x=19.5 virou a mesa do truco)
  for (const [mx, mz] of [
    [11.5, -9],
    [15.5, -9],
    [23.4, -9],
  ]) {
    add('mesa_plastico', mx, mz, 0);
    add('cadeira_plastico', mx - 0.85, mz, Math.PI / 2);
    add('cadeira_plastico', mx + 0.85, mz, -Math.PI / 2);
    add('cadeira_plastico', mx, mz + 0.85, Math.PI);
    // garrafas em cima da mesa
    for (let i = 0; i < 3; i++) out.push({ tipo: 'garrafa', x: mx + (r() - 0.5) * 0.5, z: mz + (r() - 0.5) * 0.5, y: CALCADA_ALTURA + 0.75, rotY: 0 });
  }
  // Mesas dentro do bar
  for (const [mx, mz] of [
    [11.9, -13.4],
    [11.9, -16.9],
  ]) {
    add('mesa_plastico', mx, mz, 0);
    add('cadeira_plastico', mx + 0.85, mz, -Math.PI / 2);
    add('cadeira_plastico', mx, mz - 0.85, 0);
    out.push({ tipo: 'garrafa', x: mx + 0.1, z: mz, y: CALCADA_ALTURA + 0.75, rotY: 0 });
  }
  // Pilha de caixas de cerveja ao lado do bar
  for (let i = 0; i < 3; i++) {
    out.push({ tipo: 'caixa_cerveja', x: 26.2, z: -8.4, y: CALCADA_ALTURA + i * 0.32, rotY: 0 });
    out.push({ tipo: 'caixa_cerveja', x: 26.2, z: -9.1, y: CALCADA_ALTURA + i * 0.32, rotY: 0 });
  }
  // Engradados encostados no fundo do bar, do lado da geladeira
  for (let i = 0; i < 3; i++) out.push({ tipo: 'caixa_cerveja', x: 21.85, z: -22.9, y: CALCADA_ALTURA + i * 0.32, rotY: 0 });
  // Garrafas espalhadas pela calçada e pela rua
  for (let i = 0; i < 22; i++) {
    const x = -40 + r() * 80;
    const lado = r() < 0.5 ? -1 : 1;
    const z = lado * (2 + r() * 4.6);
    add('garrafa', x, z);
  }
  // Cones em volta de um buraco na avenida e na transversal
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    add('cone', -14 + Math.cos(a) * 1.4, 1.5 + Math.sin(a) * 1.4, 0);
  }
  // Viatura virada no cruzamento, cercada de cones
  add('viatura', -1.2, 13.5, 0.4, 'lado');
  for (const [cx, cz] of [
    [-3.2, 10.5],
    [0.8, 10.6],
    [2.5, 13.8],
    [-3.5, 16.6],
  ])
    add('cone', cx, cz, 0);
  // Lixeiras nas calçadas
  for (const [lx, lz] of [
    [8, -5.2],
    [-8, -5.2],
    [-25, 5.4],
    [37, 5.4],
    [5.2, 20],
  ])
    add('lixeira', lx, lz, 0);
  // Barreiras de obra no fim das ruas ("obra da prefeitura")
  for (let i = -3; i <= 3; i++) {
    add('cone', -48.5, i * 1.2, 0);
    add('cone', 48.5, i * 1.2, 0);
    add('cone', i * 1.2, -28.5, 0);
    add('cone', i * 1.2, 28.5, 0);
  }
  return out;
})();
