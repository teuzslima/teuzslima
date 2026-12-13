import { CALCADA_ALTURA } from '../layout';
import { aplicarDamas, botDamas, novasDamas, validasDamas, vezDamas, visaoDamas, type AcaoDamas, type Damas } from './damas';
import { aplicarDomino, botDomino, novoDomino, validasDomino, vezDomino, visaoDomino, type AcaoDomino, type Domino } from './domino';
import { aplicarTruco, botTruco, novoTruco, validasTruco, vezTruco, visaoTruco, type AcaoTruco, type Truco } from './truco';

export type TipoJogo = 'truco' | 'domino' | 'damas';

/** Interface única dos três jogos: o servidor e o modo offline tratam todos do mesmo jeito. */
export interface Motor<E = unknown, A = unknown> {
  tipo: TipoJogo;
  nome: string;
  lugares: number;
  novo(seed: number): E;
  vez(e: E): number | null;
  validas(e: E, lugar: number): A[];
  aplicar(e: E, lugar: number, a: A, nomes: string[]): string | null;
  visao(e: E, lugar: number | null): unknown;
  bot(e: E, lugar: number, r: () => number): A;
  /** Time vencedor (0/1), −1 = empate, null = em andamento. */
  vencedor(e: E): number | null;
  time(lugar: number): 0 | 1;
}

const timeDupla = (l: number) => (l % 2) as 0 | 1;

export const MOTORES: Record<TipoJogo, Motor> = {
  truco: {
    tipo: 'truco',
    nome: 'Truco',
    lugares: 4,
    novo: novoTruco,
    vez: vezTruco,
    validas: validasTruco,
    aplicar: aplicarTruco,
    visao: visaoTruco,
    bot: botTruco,
    vencedor: (e) => e.vencedor,
    time: timeDupla,
  } satisfies Motor<Truco, AcaoTruco> as Motor,
  domino: {
    tipo: 'domino',
    nome: 'Dominó',
    lugares: 4,
    novo: novoDomino,
    vez: vezDomino,
    validas: validasDomino,
    aplicar: aplicarDomino,
    visao: visaoDomino,
    bot: botDomino,
    vencedor: (e) => e.vencedor,
    time: timeDupla,
  } satisfies Motor<Domino, AcaoDomino> as Motor,
  damas: {
    tipo: 'damas',
    nome: 'Damas',
    lugares: 2,
    novo: () => novasDamas(),
    vez: vezDamas,
    validas: validasDamas,
    aplicar: aplicarDamas,
    visao: visaoDamas,
    bot: (e, l, r) => botDamas(e, l, r, 3),
    vencedor: (e) => e.vencedor,
    time: (l) => l as 0 | 1,
  } satisfies Motor<Damas, AcaoDamas> as Motor,
};

export interface Lugar {
  x: number;
  z: number;
  /** Para onde a pessoa sentada olha (mesma convenção do Player: frente = (sin yaw, cos yaw)). */
  yaw: number;
}

export interface MesaJogoDef {
  id: string;
  tipo: TipoJogo;
  nome: string;
  x: number;
  z: number;
  y: number;
  /** Altura do tampo. */
  alturaTampo: number;
  lugares: Lugar[];
}

function lugaresEmVolta(x: number, z: number, n: number, dist: number): Lugar[] {
  // Lugar 0 do lado sul (+z), depois anti-horário visto de cima: leste, norte, oeste.
  const out: Lugar[] = [];
  for (let k = 0; k < n; k++) {
    const a = n === 2 ? k * Math.PI : (k * Math.PI) / 2;
    const dx = Math.sin(a) * dist;
    const dz = Math.cos(a) * dist;
    out.push({ x: x + dx, z: z + dz, yaw: Math.atan2(-dx, -dz) });
  }
  return out;
}

export const MESAS_JOGO: MesaJogoDef[] = [
  { id: 'truco_bar', tipo: 'truco', nome: 'Mesa do truco', x: 19.5, z: -9, y: CALCADA_ALTURA, alturaTampo: 0.72, lugares: lugaresEmVolta(19.5, -9, 4, 0.78) },
  { id: 'domino_praca', tipo: 'domino', nome: 'Mesa do dominó', x: 24.2, z: 22.6, y: CALCADA_ALTURA, alturaTampo: 0.72, lugares: lugaresEmVolta(24.2, 22.6, 4, 0.78) },
  { id: 'damas_praca', tipo: 'damas', nome: 'Mesa de damas', x: 18.6, z: 16.2, y: CALCADA_ALTURA, alturaTampo: 0.78, lugares: lugaresEmVolta(18.6, 16.2, 2, 0.72) },
];

export const mesaJogo = (id: string): MesaJogoDef | undefined => MESAS_JOGO.find((m) => m.id === id);

/** Alcance para sentar (m do centro da mesa). */
export const ALCANCE_MESA_JOGO = 2.4;
export function mesaJogoPerto(x: number, z: number): MesaJogoDef | null {
  let melhor: MesaJogoDef | null = null;
  let md = ALCANCE_MESA_JOGO;
  for (const m of MESAS_JOGO) {
    const d = Math.hypot(m.x - x, m.z - z);
    if (d < md) {
      md = d;
      melhor = m;
    }
  }
  return melhor;
}

/** Apostas possíveis (centavos, B$ de mentira). Só valem quando tem gente dos dois lados. */
export const APOSTAS_JOGO = [0, 200, 500, 1000, 2000] as const;
/** Tempo para um humano jogar antes de o "anjo da guarda" (bot) jogar por ele. */
export const TEMPO_VEZ_JOGO = 40_000;
/** Pausa dos bots entre jogadas (ms): mínimo + sorte. */
export const PAUSA_BOT = { min: 750, extra: 650 };

/** Nomes dos fregueses de sempre (fictícios) que completam a mesa. */
export const NOMES_BOTS = ['Seu Bené', 'Dona Cotinha', 'Tião', 'Zefa', 'Mestre Lulu', 'Biu', 'Dona Nena', 'Galego', 'Seu Tonho', 'Preta'];

export interface LugarInfo {
  /** sessionId do humano, ou '' para bot / vazio. */
  id: string;
  nome: string;
  bot: boolean;
}

/** O que todos sabem da mesa (vai em JSON no estado). */
export interface InfoMesaJogo {
  estado: 'livre' | 'jogando' | 'fim';
  lugares: LugarInfo[];
  /** Aposta de cada humano (centavos). */
  aposta: number;
  /** Quem manda na mesa (primeiro a sentar). */
  dono: string;
  /** Pote total em jogo. */
  pote: number;
  /** Resultado da última partida. */
  resultado: string;
}

export function infoVazia(def: MesaJogoDef): InfoMesaJogo {
  return { estado: 'livre', lugares: def.lugares.map(() => ({ id: '', nome: '', bot: false })), aposta: 0, dono: '', pote: 0, resultado: '' };
}

/**
 * Quem leva o pote: os humanos do time vencedor dividem (o resto da divisão fica com o primeiro).
 * Empate: devolve a aposta de cada um. Se quem ganhou já levantou da mesa, o pote fica com a casa.
 */
export function dividirPote(lugares: LugarInfo[], apostaram: string[], aposta: number, vencedor: number, time: (l: number) => 0 | 1): Map<string, number> {
  const out = new Map<string, number>();
  const pote = apostaram.length * aposta;
  if (!pote) return out;
  const ganhadores = vencedor < 0 ? [] : [...new Set(lugares.map((l, k) => (l.id && !l.bot && time(k) === vencedor && apostaram.includes(l.id) ? l.id : '')).filter(Boolean))];
  if (vencedor < 0) {
    for (const id of apostaram) out.set(id, (out.get(id) ?? 0) + aposta);
    return out;
  }
  if (!ganhadores.length) return out;
  const parte = Math.floor(pote / ganhadores.length);
  ganhadores.forEach((id, i) => out.set(id, parte + (i === 0 ? pote - parte * ganhadores.length : 0)));
  return out;
}

/** A aposta só vale com humanos nos dois times. */
export function apostaValeEntre(lugares: LugarInfo[], time: (l: number) => 0 | 1): boolean {
  const t = new Set(lugares.map((l, k) => (l.id && !l.bot ? time(k) : -1)).filter((x) => x >= 0));
  return t.size === 2;
}
