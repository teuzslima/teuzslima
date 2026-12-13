import dados from './canais.json';
import { mulberry32 } from './sinuca';

/**
 * TV do bar (M4). A programação vem de `canais.json` e roda "desde sempre":
 * o que passa num canal depende só do relógio do servidor, então todo mundo vê o mesmo trecho.
 * O servidor guarda só o canal sintonizado; cada cliente calcula o offset com o relógio do servidor.
 * Uma mídia pode ter `url` (vídeo próprio, ex.: /assets/tv/clipe.mp4); sem url o cliente desenha o programa.
 */

export type TipoMidia = 'futebol' | 'novela' | 'clipe' | 'jornal' | 'comercial' | 'tempo';
export interface Midia {
  id: string;
  titulo: string;
  tipo: TipoMidia;
  /** Duração em segundos. */
  dur: number;
  url?: string;
}
export interface Canal {
  id: string;
  nome: string;
  midias: Midia[];
}

const TIPOS: TipoMidia[] = ['futebol', 'novela', 'clipe', 'jornal', 'comercial', 'tempo'];

/** Valida o JSON de canais (descarta mídias quebradas). */
export function validarCanais(x: unknown): Canal[] {
  const lista = (x as { canais?: unknown })?.canais;
  if (!Array.isArray(lista)) return [];
  const out: Canal[] = [];
  for (const c of lista) {
    if (!c || typeof c.id !== 'string' || typeof c.nome !== 'string' || !Array.isArray(c.midias)) continue;
    const midias: Midia[] = [];
    for (const m of c.midias) {
      if (!m || typeof m.id !== 'string' || typeof m.titulo !== 'string' || !TIPOS.includes(m.tipo) || typeof m.dur !== 'number' || !(m.dur >= 10)) continue;
      midias.push({ id: m.id, titulo: m.titulo, tipo: m.tipo, dur: Math.round(m.dur), ...(typeof m.url === 'string' && m.url ? { url: m.url } : {}) });
    }
    if (midias.length) out.push({ id: c.id, nome: c.nome, midias });
  }
  return out;
}

export const CANAIS: Canal[] = validarCanais(dados);
export const CANAL_PADRAO = CANAIS[0]?.id ?? 'esporte';
/** Onde fica a TV do bar (mundo) e de que distância dá para mexer no controle. */
export const TV_BAR = { x: 24.6, z: -15.5, alcance: 5.5 };

export function canal(id: string): Canal | undefined {
  return CANAIS.find((c) => c.id === id);
}

export interface NoAr {
  canal: Canal;
  midia: Midia;
  /** Segundos desde o começo da mídia. */
  offset: number;
  /** Quantas voltas a grade do canal já deu (muda o jogo, o capítulo...). */
  ciclo: number;
  /** Semente estável para esta exibição. */
  seed: number;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** O que está passando no canal no instante `ms` (relógio do servidor, epoch ms). */
export function noAr(canalId: string, ms: number): NoAr | null {
  const c = canal(canalId);
  if (!c) return null;
  const total = c.midias.reduce((s, m) => s + m.dur, 0);
  const t = ms / 1000;
  const ciclo = Math.floor(t / total);
  let resto = t - ciclo * total;
  for (const m of c.midias) {
    if (resto < m.dur) return { canal: c, midia: m, offset: resto, ciclo, seed: hash(`${c.id}|${m.id}|${ciclo}`) };
    resto -= m.dur;
  }
  const m = c.midias[c.midias.length - 1];
  return { canal: c, midia: m, offset: m.dur - 0.001, ciclo, seed: hash(`${c.id}|${m.id}|${ciclo}`) };
}

// ───────────────────────────── futebol fictício ─────────────────────────────

export const TIMES = [
  { nome: 'Caju FC', sigla: 'CAJ', cor: '#f08c00', cor2: '#2b8a3e' },
  { nome: 'Siri EC', sigla: 'SIR', cor: '#e03131', cor2: '#ffffff' },
  { nome: 'Atlético Farol', sigla: 'FAR', cor: '#1c7ed6', cor2: '#ffd43b' },
  { nome: 'Mangue Seco', sigla: 'MAN', cor: '#5c940d', cor2: '#212529' },
  { nome: 'Coroa do Meio', sigla: 'COR', cor: '#7048e8', cor2: '#ffffff' },
  { nome: 'Tamandaré', sigla: 'TAM', cor: '#212529', cor2: '#f8f9fa' },
] as const;

const ARTILHEIROS = ['Zé Caju', 'Biu', 'Tonho', 'Galeguinho', 'Pirambu', 'Neném', 'Cabeção', 'Raimundinho', 'Xuxa', 'Mainha', 'Tatu', 'Pé de Pano'];

export interface Gol {
  minuto: number;
  time: 0 | 1;
  autor: string;
}

export interface Jogo {
  casa: (typeof TIMES)[number];
  fora: (typeof TIMES)[number];
  /** Todos os gols do jogo (inclusive os que ainda não aconteceram). */
  gols: Gol[];
}

/** O jogo inteiro, sorteado pela semente (mesmo resultado em todo lugar). */
export function jogoDaSemente(seed: number): Jogo {
  const r = mulberry32(seed);
  const a = Math.floor(r() * TIMES.length);
  let b = Math.floor(r() * (TIMES.length - 1));
  if (b >= a) b++;
  // 0 a 5 gols, mais chance de jogo apertado
  const pesos = [0.12, 0.24, 0.26, 0.2, 0.12, 0.06];
  let n = 0;
  for (let x = r(), acc = 0; n < pesos.length; n++) {
    acc += pesos[n];
    if (x < acc) break;
  }
  const gols: Gol[] = [];
  for (let i = 0; i < n; i++) gols.push({ minuto: 1 + Math.floor(r() * 90), time: r() < 0.55 ? 0 : 1, autor: ARTILHEIROS[Math.floor(r() * ARTILHEIROS.length)] });
  gols.sort((x, y) => x.minuto - y.minuto);
  return { casa: TIMES[a], fora: TIMES[b], gols };
}

export interface Placar {
  jogo: Jogo;
  minuto: number;
  casa: number;
  fora: number;
  /** Gol mais recente (para a vinheta de "GOOOL"), com segundos desde que saiu. */
  ultimo: (Gol & { ha: number }) | null;
  fim: boolean;
  intervalo: boolean;
}

/**
 * Placar ao vivo: a mídia de `dur` segundos vira 90 minutos de jogo, com 1 minuto de intervalo no meio.
 */
export function placar(seed: number, offset: number, dur: number): Placar {
  const jogo = jogoDaSemente(seed);
  const metade = (dur - 60) / 2;
  let minuto: number;
  let intervalo = false;
  if (offset < metade) minuto = (offset / metade) * 45;
  else if (offset < metade + 60) {
    minuto = 45;
    intervalo = true;
  } else minuto = 45 + ((offset - metade - 60) / metade) * 45;
  const fim = offset >= dur - 1;
  minuto = fim ? 90 : Math.min(90, minuto);
  const segPorMin = metade / 45;
  let casa = 0;
  let fora = 0;
  let ultimo: Placar['ultimo'] = null;
  for (const g of jogo.gols) {
    if (g.minuto > minuto) break;
    if (g.time === 0) casa++;
    else fora++;
    ultimo = { ...g, ha: (minuto - g.minuto) * segPorMin + (g.minuto <= 45 && minuto > 45 ? 60 : 0) };
  }
  return { jogo, minuto: Math.floor(minuto), casa, fora, ultimo, fim, intervalo };
}

/** Controle remoto: canal válido? */
export function validarCanal(x: unknown): string | null {
  return typeof x === 'string' && canal(x) ? x : null;
}
