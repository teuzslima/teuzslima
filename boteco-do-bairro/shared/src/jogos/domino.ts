import { mulberry32 } from '../sinuca';

/**
 * Dominó em duplas (jeito de praça): 28 pedras (duplo-seis), 7 para cada um, sem monte.
 * Lugares 0 e 2 contra 1 e 3. A primeira mão sai com a carroça de 6 (6|6); as outras, quem bateu.
 * Quem não tem pedra que encaixe, passa. Bateu (acabou as pedras): a dupla marca os pontos
 * que sobraram na mão dos adversários. Trancou (ninguém joga): ganha a dupla com menos pontos na mão.
 * A partida vai até 50.
 */

export const PONTOS_DOMINO = 50;
export type Pedra = [number, number];

export interface Domino {
  pontos: [number, number];
  nMao: number;
  maos: Pedra[][];
  /** Pedras na mesa, da ponta esquerda para a direita (já viradas para encaixar). */
  linha: Pedra[];
  /** Quantas pedras entraram pela esquerda (a primeira pedra é linha[nEsq]). */
  nEsq: number;
  vez: number;
  passes: number;
  /** Quem começa a próxima mão. */
  saida: number;
  vencedor: 0 | 1 | null;
  lance: string;
  seed: number;
}

export type AcaoDomino = { t: 'pedra'; i: number; lado: 'esq' | 'dir' } | { t: 'passar' };

const timeDe = (l: number): 0 | 1 => (l % 2) as 0 | 1;
const soma = (m: Pedra[]) => m.reduce((s, p) => s + p[0] + p[1], 0);

export function novoDomino(seed: number): Domino {
  const e: Domino = { pontos: [0, 0], nMao: 0, maos: [], linha: [], nEsq: 0, vez: 0, passes: 0, saida: -1, vencedor: null, lance: '', seed };
  darPedras(e);
  return e;
}

function darPedras(e: Domino): void {
  e.nMao++;
  const todas: Pedra[] = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) todas.push([a, b]);
  const r = mulberry32(e.seed * 613 + e.nMao);
  for (let i = todas.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [todas[i], todas[j]] = [todas[j], todas[i]];
  }
  e.maos = [0, 1, 2, 3].map((k) => todas.slice(k * 7, k * 7 + 7));
  e.linha = [];
  e.nEsq = 0;
  e.passes = 0;
  if (e.saida < 0) {
    e.vez = e.maos.findIndex((m) => m.some((p) => p[0] === 6 && p[1] === 6));
    e.lance = 'Sai a carroça de 6!';
  } else {
    e.vez = e.saida;
    e.lance = 'Nova mão.';
  }
}

export const pontas = (e: Domino): [number, number] | null => (e.linha.length ? [e.linha[0][0], e.linha[e.linha.length - 1][1]] : null);

export function vezDomino(e: Domino): number | null {
  return e.vencedor === null ? e.vez : null;
}

export function validasDomino(e: Domino, lugar: number): AcaoDomino[] {
  if (vezDomino(e) !== lugar) return [];
  const out: AcaoDomino[] = [];
  const p = pontas(e);
  e.maos[lugar].forEach((pd, i) => {
    if (!p) {
      // primeira pedra da partida: só a carroça de 6
      if (e.nMao === 1 && e.saida < 0 && !(pd[0] === 6 && pd[1] === 6)) return;
      out.push({ t: 'pedra', i, lado: 'dir' });
      return;
    }
    if (pd[0] === p[0] || pd[1] === p[0]) out.push({ t: 'pedra', i, lado: 'esq' });
    if (pd[0] === p[1] || pd[1] === p[1]) out.push({ t: 'pedra', i, lado: 'dir' });
  });
  if (out.length === 0) out.push({ t: 'passar' });
  return out;
}

const nome = (p: Pedra) => `[${p[0]}|${p[1]}]`;

export function aplicarDomino(e: Domino, lugar: number, a: AcaoDomino, nomes: string[] = ['Lugar 1', 'Lugar 2', 'Lugar 3', 'Lugar 4']): string | null {
  const ok = validasDomino(e, lugar).some((v) => v.t === a.t && (v.t === 'passar' || (a.t === 'pedra' && v.i === a.i && v.lado === a.lado)));
  if (!ok) return 'Jogada inválida.';
  const quem = nomes[lugar];
  if (a.t === 'passar') {
    e.passes++;
    e.lance = `${quem} passou.`;
    if (e.passes >= 4) return fecharMao(e, null, nomes);
    e.vez = (lugar + 1) % 4;
    return null;
  }
  const pd = e.maos[lugar].splice(a.i, 1)[0];
  const p = pontas(e);
  if (!p) e.linha.push([pd[0], pd[1]]);
  else if (a.lado === 'esq') {
    e.linha.unshift(pd[1] === p[0] ? [pd[0], pd[1]] : [pd[1], pd[0]]);
    e.nEsq++;
  }
  else e.linha.push(pd[0] === p[1] ? [pd[0], pd[1]] : [pd[1], pd[0]]);
  e.passes = 0;
  e.lance = `${quem} jogou ${nome(pd)}.`;
  if (e.maos[lugar].length === 0) return fecharMao(e, lugar, nomes);
  e.vez = (lugar + 1) % 4;
  return null;
}

function fecharMao(e: Domino, bateu: number | null, nomes: string[]): null {
  let time: 0 | 1;
  let frase: string;
  if (bateu !== null) {
    time = timeDe(bateu);
    e.saida = bateu;
    frase = `${nomes[bateu]} bateu!`;
  } else {
    const s0 = soma(e.maos[0]) + soma(e.maos[2]);
    const s1 = soma(e.maos[1]) + soma(e.maos[3]);
    if (s0 === s1) {
      e.lance = 'Trancou empatado: ninguém marca.';
      darPedras(e);
      return null;
    }
    time = s0 < s1 ? 0 : 1;
    e.saida = e.vez;
    frase = 'Trancou!';
  }
  const ganho = soma(e.maos[(1 - time) as number]) + soma(e.maos[(3 - time) as number]);
  e.pontos[time] += Math.max(1, ganho);
  const dupla = `${nomes[time]} e ${nomes[time + 2]}`;
  if (e.pontos[time] >= PONTOS_DOMINO) {
    e.vencedor = time;
    e.lance = `${frase} ${dupla} fazem ${Math.max(1, ganho)} e ganham a partida!`;
    return null;
  }
  darPedras(e);
  e.lance = `${frase} ${dupla} fazem ${Math.max(1, ganho)}. ${e.lance}`;
  return null;
}

export interface VisaoDomino {
  pontos: [number, number];
  linha: Pedra[];
  nEsq: number;
  maos: (Pedra[] | number)[];
  vez: number | null;
  vencedor: 0 | 1 | null;
  lance: string;
  validas: AcaoDomino[];
}

export function visaoDomino(e: Domino, lugar: number | null): VisaoDomino {
  return {
    pontos: [e.pontos[0], e.pontos[1]],
    linha: e.linha.map((p) => [p[0], p[1]]),
    nEsq: e.nEsq,
    maos: e.maos.map((m, k) => (k === lugar ? m.map((p) => [p[0], p[1]] as Pedra) : m.length)),
    vez: vezDomino(e),
    vencedor: e.vencedor,
    lance: e.lance,
    validas: lugar === null ? [] : validasDomino(e, lugar),
  };
}

/** Bot: joga a pedra mais pesada que encaixa (carroça primeiro). */
export function botDomino(e: Domino, lugar: number, r: () => number): AcaoDomino {
  const v = validasDomino(e, lugar);
  const pedras = v.filter((a): a is Extract<AcaoDomino, { t: 'pedra' }> => a.t === 'pedra');
  if (!pedras.length) return { t: 'passar' };
  const peso = (a: Extract<AcaoDomino, { t: 'pedra' }>) => {
    const p = e.maos[lugar][a.i];
    return p[0] + p[1] + (p[0] === p[1] ? 4 : 0) + r() * 0.5;
  };
  return pedras.sort((x, y) => peso(y) - peso(x))[0];
}
