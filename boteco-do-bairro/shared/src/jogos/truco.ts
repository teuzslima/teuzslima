import { mulberry32 } from '../sinuca';

/**
 * Truco paulista (2×2). Lugares 0 e 2 são o time 0 ("nós" de quem senta no 0); 1 e 3 o time 1.
 * Baralho de 40 cartas (sem 8, 9 e 10). Carta = número 0..39: valor = floor(c/4), naipe = c%4.
 * Valores (fraco → forte): 4 5 6 7 Q J K A 2 3. Naipes na ordem das manilhas: ♦ ♠ ♥ ♣ (zap).
 * Manilha = a carta seguinte à vira.
 */

export const VALORES = ['4', '5', '6', '7', 'Q', 'J', 'K', 'A', '2', '3'] as const;
export const NAIPES = ['♦', '♠', '♥', '♣'] as const;
export const NOME_NAIPE = ['ouros', 'espadas', 'copas', 'paus'] as const;
export const PONTOS_TRUCO = 12;
const ESCADA = [1, 3, 6, 9, 12];
const NOME_VALOR: Record<number, string> = { 3: 'TRUCO', 6: 'SEIS', 9: 'NOVE', 12: 'DOZE' };

export const valorDe = (c: number): number => Math.floor(c / 4);
export const naipeDe = (c: number): number => c % 4;
export const nomeCarta = (c: number): string => `${VALORES[valorDe(c)]}${NAIPES[naipeDe(c)]}`;
export const timeDe = (lugar: number): 0 | 1 => (lugar % 2) as 0 | 1;

/** Força da carta com a vira dada (coberta = −1). Manilhas: 10..13. */
export function forca(c: number, vira: number): number {
  const manilha = (valorDe(vira) + 1) % 10;
  return valorDe(c) === manilha ? 10 + naipeDe(c) : valorDe(c);
}

export interface Jogada {
  lugar: number;
  carta: number;
  coberta: boolean;
}

export interface Truco {
  pontos: [number, number];
  /** Número da mão (para a semente e o rodízio do carteador). */
  nMao: number;
  dealer: number;
  maos: number[][];
  vira: number;
  /** Cartas da vaza em andamento. */
  mesa: Jogada[];
  /** Vazas já jogadas: time vencedor (−1 = empate/cangou) e as cartas. */
  vazas: { time: -1 | 0 | 1; jogadas: Jogada[] }[];
  vez: number;
  /** Quanto vale a mão agora. */
  valor: number;
  /** Pedido de truco esperando resposta. */
  pedido: { time: 0 | 1; valor: number; responde: number; volta: number } | null;
  /** Último time que aumentou (não pode aumentar de novo em seguida). */
  aumentou: 0 | 1 | null;
  /** Mão de onze: o time com 11 decide se joga. */
  onze: { time: 0 | 1; decide: number } | null;
  /** Mão de ferro (os dois com 11): ninguém vê as cartas do parceiro, vale 1. */
  ferro: boolean;
  vencedor: 0 | 1 | null;
  lance: string;
  seed: number;
}

export type AcaoTruco =
  | { t: 'carta'; i: number; coberta?: boolean }
  | { t: 'truco' }
  | { t: 'aceitar' }
  | { t: 'correr' }
  | { t: 'onze'; jogar: boolean };

function embaralhar(seed: number): number[] {
  const r = mulberry32(seed);
  const b = Array.from({ length: 40 }, (_, i) => i);
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

export function novoTruco(seed: number): Truco {
  const e: Truco = { pontos: [0, 0], nMao: 0, dealer: 3, maos: [[], [], [], []], vira: 0, mesa: [], vazas: [], vez: 0, valor: 1, pedido: null, aumentou: null, onze: null, ferro: false, vencedor: null, lance: '', seed };
  darCartas(e);
  return e;
}

function darCartas(e: Truco): void {
  e.nMao++;
  e.dealer = (e.dealer + 1) % 4;
  const b = embaralhar(e.seed * 977 + e.nMao);
  e.maos = [0, 1, 2, 3].map((k) => b.slice(k * 3, k * 3 + 3));
  e.vira = b[12];
  e.mesa = [];
  e.vazas = [];
  e.valor = 1;
  e.pedido = null;
  e.aumentou = null;
  e.vez = (e.dealer + 1) % 4;
  e.onze = null;
  e.ferro = e.pontos[0] === 11 && e.pontos[1] === 11;
  const manilha = VALORES[(valorDe(e.vira) + 1) % 10];
  e.lance = `Vira ${nomeCarta(e.vira)}: manilha é ${manilha}.`;
  if (!e.ferro) {
    const t = e.pontos[0] === 11 ? 0 : e.pontos[1] === 11 ? 1 : null;
    if (t !== null) {
      // decide quem do time de 11 vem primeiro depois do carteador
      const decide = timeDe((e.dealer + 1) % 4) === t ? (e.dealer + 1) % 4 : (e.dealer + 2) % 4;
      e.onze = { time: t, decide };
      e.vez = decide;
      e.lance += ` Mão de onze: ${t === 0 ? 'nós' : 'eles'} decidem se jogam.`;
    }
  } else e.lance += ' Mão de ferro!';
}

/** Quem pode agir agora (null = acabou). */
export function vezTruco(e: Truco): number | null {
  if (e.vencedor !== null) return null;
  if (e.onze) return e.onze.decide;
  if (e.pedido) return e.pedido.responde;
  return e.vez;
}

export function validasTruco(e: Truco, lugar: number): AcaoTruco[] {
  if (vezTruco(e) !== lugar) return [];
  if (e.onze) return [{ t: 'onze', jogar: true }, { t: 'onze', jogar: false }];
  const meu = timeDe(lugar);
  const out: AcaoTruco[] = [];
  const podeAumentar = !e.ferro && e.pontos[0] !== 11 && e.pontos[1] !== 11;
  if (e.pedido) {
    out.push({ t: 'aceitar' }, { t: 'correr' });
    if (podeAumentar && e.pedido.valor < 12) out.push({ t: 'truco' });
    return out;
  }
  e.maos[lugar].forEach((_, i) => {
    out.push({ t: 'carta', i });
    if (e.vazas.length > 0) out.push({ t: 'carta', i, coberta: true });
  });
  if (podeAumentar && e.valor < 12 && e.aumentou !== meu) out.push({ t: 'truco' });
  return out;
}

const proxValor = (v: number): number => ESCADA[Math.min(ESCADA.length - 1, ESCADA.indexOf(v) + 1)];
const nomeTime = (t: 0 | 1, nomes: string[]): string => `${nomes[t]} e ${nomes[t + 2]}`;

function marcar(e: Truco, time: 0 | 1, pontos: number, frase: string): void {
  e.pontos[time] = Math.min(PONTOS_TRUCO, e.pontos[time] + pontos);
  e.lance = frase;
  if (e.pontos[time] >= PONTOS_TRUCO) {
    e.vencedor = time;
    return;
  }
  darCartas(e);
  e.lance = `${frase} ${e.lance}`;
}

/** Quem ganhou a mão pelas vazas jogadas (null = ainda não decidiu). */
export function vencedorDaMao(vazas: { time: -1 | 0 | 1 }[]): -1 | 0 | 1 | null {
  const t = vazas.map((v) => v.time);
  const vit = (k: 0 | 1) => t.filter((x) => x === k).length;
  if (vit(0) >= 2) return 0;
  if (vit(1) >= 2) return 1;
  if (t.length >= 2) {
    // empate na primeira: quem ganhar a segunda leva; empate depois: leva quem fez a primeira
    if (t[0] === -1 && t[1] !== -1) return t[1];
    if (t[0] !== -1 && t[1] === -1) return t[0];
  }
  if (t.length === 3) {
    if (t[0] === -1 && t[1] === -1) return t[2];
    if (t[2] === -1) return t[0] === -1 ? t[1] : t[0];
  }
  return null;
}

/** Aplica a ação (já validada). Devolve erro ou null. `nomes` = nomes dos 4 lugares. */
export function aplicarTruco(e: Truco, lugar: number, a: AcaoTruco, nomes: string[] = ['Lugar 1', 'Lugar 2', 'Lugar 3', 'Lugar 4']): string | null {
  const igual = (v: AcaoTruco) =>
    v.t === a.t && (v.t !== 'carta' || (a.t === 'carta' && v.i === a.i && !!v.coberta === !!a.coberta)) && (v.t !== 'onze' || (a.t === 'onze' && v.jogar === a.jogar));
  const ok = validasTruco(e, lugar).some(igual);
  if (!ok) return 'Jogada inválida.';
  const meu = timeDe(lugar);
  const quem = nomes[lugar];
  if (a.t === 'onze') {
    const o = e.onze!;
    e.onze = null;
    if (!a.jogar) {
      marcar(e, (1 - o.time) as 0 | 1, 1, `${quem} correu da mão de onze.`);
      return null;
    }
    e.valor = 3;
    e.aumentou = o.time; // ninguém pede truco na mão de onze
    e.vez = (e.dealer + 1) % 4;
    e.lance = `${quem} topou a mão de onze: vale 3!`;
    return null;
  }
  if (a.t === 'truco') {
    if (e.pedido) {
      // aumentou o pedido que recebeu
      const novo = proxValor(e.pedido.valor);
      e.valor = e.pedido.valor;
      e.pedido = { time: meu, valor: novo, responde: (lugar + 1) % 4, volta: e.pedido.volta };
    } else e.pedido = { time: meu, valor: proxValor(e.valor), responde: (lugar + 1) % 4, volta: lugar };
    e.aumentou = meu;
    e.lance = `${quem}: ${NOME_VALOR[e.pedido.valor] ?? 'TRUCO'}!`;
    return null;
  }
  if (a.t === 'aceitar') {
    const p = e.pedido!;
    e.valor = p.valor;
    e.pedido = null;
    e.vez = p.volta;
    e.lance = `${quem}: desce! Valendo ${e.valor}.`;
    return null;
  }
  if (a.t === 'correr') {
    const p = e.pedido!;
    e.pedido = null;
    marcar(e, p.time, e.valor, `${quem} correu. ${nomeTime(p.time, nomes)} levam ${e.valor}.`);
    return null;
  }
  // carta
  const c = e.maos[lugar].splice(a.i, 1)[0];
  e.mesa.push({ lugar, carta: c, coberta: !!a.coberta });
  e.lance = `${quem} jogou ${a.coberta ? 'uma coberta' : nomeCarta(c)}.`;
  if (e.mesa.length < 4) {
    e.vez = (lugar + 1) % 4;
    return null;
  }
  // fecha a vaza
  const f = (j: Jogada) => (j.coberta ? -1 : forca(j.carta, e.vira));
  const top = Math.max(...e.mesa.map(f));
  const tops = e.mesa.filter((j) => f(j) === top);
  const times = new Set(tops.map((j) => timeDe(j.lugar)));
  const tVaza: -1 | 0 | 1 = times.size > 1 ? -1 : timeDe(tops[0].lugar);
  e.vazas.push({ time: tVaza, jogadas: e.mesa });
  e.mesa = [];
  e.vez = tops[0].lugar;
  const v = vencedorDaMao(e.vazas);
  const fraseVaza = tVaza === -1 ? 'Cangou (empate)!' : `${nomes[tops[0].lugar]} fez a vaza.`;
  if (v === null) {
    e.lance = fraseVaza;
    return null;
  }
  if (v === -1) marcar(e, 0, 0, `${fraseVaza} Mão empatada, ninguém pontua.`);
  else marcar(e, v, e.valor, `${fraseVaza} ${nomeTime(v, nomes)} levam ${e.valor}.`);
  return null;
}

/** O que um lugar vê: as próprias cartas (e as do parceiro na mão de onze); dos outros, só quantas têm. */
export interface VisaoTruco {
  pontos: [number, number];
  vira: number;
  mesa: Jogada[];
  vazas: { time: -1 | 0 | 1; jogadas: Jogada[] }[];
  maos: (number[] | number)[];
  valor: number;
  pedido: Truco['pedido'];
  onze: Truco['onze'];
  ferro: boolean;
  vez: number | null;
  vencedor: 0 | 1 | null;
  lance: string;
  dealer: number;
  podeTruco: boolean;
}

export function visaoTruco(e: Truco, lugar: number | null): VisaoTruco {
  const parceiroVisivel = lugar !== null && e.onze !== null && timeDe(lugar) === e.onze.time;
  const esconde = (j: Jogada): Jogada => (j.coberta ? { ...j, carta: -1 } : j);
  return {
    pontos: [e.pontos[0], e.pontos[1]],
    vira: e.vira,
    mesa: e.mesa.map(esconde),
    vazas: e.vazas.map((v) => ({ time: v.time, jogadas: v.jogadas.map(esconde) })),
    maos: e.maos.map((m, k) => (k === lugar || (parceiroVisivel && k === (lugar! + 2) % 4) ? [...m] : m.length)),
    valor: e.valor,
    pedido: e.pedido,
    onze: e.onze,
    ferro: e.ferro,
    vez: vezTruco(e),
    vencedor: e.vencedor,
    lance: e.lance,
    dealer: e.dealer,
    podeTruco: lugar !== null && validasTruco(e, lugar).some((a) => a.t === 'truco'),
  };
}

/** Bot simples: joga para ganhar a vaza com a menor carta que dá, pede truco com mão boa, às vezes blefa. */
export function botTruco(e: Truco, lugar: number, r: () => number): AcaoTruco {
  const validas = validasTruco(e, lugar);
  const mao = e.maos[lugar];
  const f = (c: number) => forca(c, e.vira);
  const forte = mao.reduce((s, c) => s + (f(c) >= 10 ? 3 : f(c) >= 7 ? 1 : 0), 0) + e.vazas.filter((v) => v.time === timeDe(lugar)).length * 2;
  if (e.onze) return { t: 'onze', jogar: forte >= 3 || r() < 0.35 };
  if (e.pedido) {
    if (validas.some((a) => a.t === 'truco') && forte >= 6 && r() < 0.5) return { t: 'truco' };
    return forte >= 3 || r() < 0.25 ? { t: 'aceitar' } : { t: 'correr' };
  }
  if (validas.some((a) => a.t === 'truco') && (forte >= 5 ? r() < 0.55 : r() < 0.06)) return { t: 'truco' };
  // a carta: o que precisa para ganhar a vaza
  const melhorMesa = e.mesa.length ? Math.max(...e.mesa.map((j) => (j.coberta ? -1 : f(j.carta)))) : -2;
  const parceiroGanhando = e.mesa.length > 0 && e.mesa.some((j) => timeDe(j.lugar) === timeDe(lugar) && !j.coberta && f(j.carta) === melhorMesa);
  const ordem = mao.map((c, i) => ({ c, i, f: f(c) })).sort((a, b) => a.f - b.f);
  if (parceiroGanhando) return { t: 'carta', i: ordem[0].i };
  const ganha = ordem.find((x) => x.f > melhorMesa);
  if (e.mesa.length === 0) {
    // abrindo: na primeira vaza joga a do meio; depois, a mais forte se já ganhou uma
    const k = e.vazas.length === 0 ? Math.floor(ordem.length / 2) : ordem.length - 1;
    return { t: 'carta', i: ordem[k].i };
  }
  return { t: 'carta', i: (ganha ?? ordem[0]).i };
}
