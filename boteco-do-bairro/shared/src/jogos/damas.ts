/**
 * Damas brasileiras (8×8). Lugar 0 = brancas (começa, sobe o tabuleiro), lugar 1 = pretas.
 * Casa = linha*8 + coluna; só as casas escuras ((l+c) ímpar) são usadas.
 * Regras: captura obrigatória e pela maioria (a sequência que come mais peças); pedra come para
 * frente e para trás; dama anda e come à distância ("voa"); vira dama quem termina na última linha.
 * Empate depois de 20 lances seguidos só de damas sem captura. Perde quem não tem lance.
 */

export type Tabuleiro = number[]; // 0 vazio, 1 pedra branca, 2 dama branca, -1 pedra preta, -2 dama preta

export interface Damas {
  tab: Tabuleiro;
  vez: 0 | 1;
  /** Lances seguidos só de damas, sem captura. */
  semCaptura: number;
  /** 0/1 = venceu; -1 = empate. */
  vencedor: 0 | 1 | -1 | null;
  ultimo: number[] | null;
  lance: string;
  lances: number;
}

export type AcaoDamas = { t: 'mover'; c: number[] };

const DIRS: [number, number][] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];
const dentro = (l: number, c: number) => l >= 0 && l < 8 && c >= 0 && c < 8;
const cor = (p: number): 0 | 1 | null => (p > 0 ? 0 : p < 0 ? 1 : null);
export const nomeCasa = (i: number): string => `${'abcdefgh'[i % 8]}${8 - Math.floor(i / 8)}`;

export function novasDamas(): Damas {
  const tab: Tabuleiro = new Array(64).fill(0);
  for (let l = 0; l < 8; l++)
    for (let c = 0; c < 8; c++) {
      if ((l + c) % 2 === 0) continue;
      if (l <= 2) tab[l * 8 + c] = -1;
      if (l >= 5) tab[l * 8 + c] = 1;
    }
  return { tab, vez: 0, semCaptura: 0, vencedor: null, ultimo: null, lance: 'Brancas começam.', lances: 0 };
}

interface Lance {
  c: number[];
  comidas: number[];
}

/** Sequências de captura a partir de `de` (DFS; peças comidas ficam no tabuleiro até o fim, sem ser puladas de novo). */
function capturas(tab: Tabuleiro, de: number, peca: number): Lance[] {
  const out: Lance[] = [];
  const meu = cor(peca);
  const dama = Math.abs(peca) === 2;
  // a casa de onde a peça saiu conta como vazia; as comidas ficam (bloqueiam) até o fim do lance
  const vazia = (i: number) => i === de || tab[i] === 0;
  const dfs = (pos: number, caminho: number[], comidas: number[]) => {
    let achou = false;
    const l0 = Math.floor(pos / 8);
    const c0 = pos % 8;
    for (const [dl, dc] of DIRS) {
      let l = l0 + dl;
      let c = c0 + dc;
      if (dama)
        while (dentro(l, c) && vazia(l * 8 + c)) {
          l += dl;
          c += dc;
        }
      if (!dentro(l, c)) continue;
      const alvo = l * 8 + c;
      const p = vazia(alvo) ? 0 : tab[alvo];
      if (p === 0 || cor(p) === meu || comidas.includes(alvo)) continue;
      let l2 = l + dl;
      let c2 = c + dc;
      while (dentro(l2, c2) && vazia(l2 * 8 + c2)) {
        const pouso = l2 * 8 + c2;
        achou = true;
        dfs(pouso, [...caminho, pouso], [...comidas, alvo]);
        if (!dama) break;
        l2 += dl;
        c2 += dc;
      }
    }
    if (!achou && comidas.length) out.push({ c: caminho, comidas });
  };
  dfs(de, [de], []);
  return out;
}

/** Todos os lances legais do lado `lado` (já com a regra da maioria). */
export function lancesDamas(tab: Tabuleiro, lado: 0 | 1): Lance[] {
  let caps: Lance[] = [];
  const simples: Lance[] = [];
  for (let i = 0; i < 64; i++) {
    const p = tab[i];
    if (cor(p) !== lado) continue;
    caps = caps.concat(capturas(tab, i, p));
    const l0 = Math.floor(i / 8);
    const c0 = i % 8;
    const dama = Math.abs(p) === 2;
    for (const [dl, dc] of DIRS) {
      if (!dama && dl !== (lado === 0 ? -1 : 1)) continue;
      let l = l0 + dl;
      let c = c0 + dc;
      while (dentro(l, c) && tab[l * 8 + c] === 0) {
        simples.push({ c: [i, l * 8 + c], comidas: [] });
        if (!dama) break;
        l += dl;
        c += dc;
      }
    }
  }
  if (caps.length) {
    const max = Math.max(...caps.map((x) => x.comidas.length));
    return caps.filter((x) => x.comidas.length === max);
  }
  return simples;
}

export function vezDamas(e: Damas): 0 | 1 | null {
  return e.vencedor === null ? e.vez : null;
}

export function validasDamas(e: Damas, lugar: number): AcaoDamas[] {
  if (vezDamas(e) !== lugar) return [];
  return lancesDamas(e.tab, e.vez).map((l) => ({ t: 'mover', c: l.c }));
}

function executar(tab: Tabuleiro, l: Lance): { tab: Tabuleiro; virou: boolean } {
  const t = [...tab];
  const de = l.c[0];
  const para = l.c[l.c.length - 1];
  const p = t[de];
  t[de] = 0;
  for (const x of l.comidas) t[x] = 0;
  const linha = Math.floor(para / 8);
  let virou = false;
  if (p === 1 && linha === 0) {
    t[para] = 2;
    virou = true;
  } else if (p === -1 && linha === 7) {
    t[para] = -2;
    virou = true;
  } else t[para] = p;
  return { tab: t, virou };
}

export function aplicarDamas(e: Damas, lugar: number, a: AcaoDamas, nomes: string[] = ['Brancas', 'Pretas']): string | null {
  if (vezDamas(e) !== lugar || !Array.isArray(a?.c)) return 'Jogada inválida.';
  const l = lancesDamas(e.tab, e.vez).find((x) => x.c.length === a.c.length && x.c.every((v, k) => v === a.c[k]));
  if (!l) return 'Jogada inválida.';
  const eraDama = Math.abs(e.tab[l.c[0]]) === 2;
  const r = executar(e.tab, l);
  e.tab = r.tab;
  e.ultimo = l.c;
  e.lances++;
  e.semCaptura = l.comidas.length === 0 && eraDama ? e.semCaptura + 1 : 0;
  e.lance = `${nomes[lugar]}: ${l.c.map(nomeCasa).join(l.comidas.length ? '×' : '-')}${l.comidas.length > 1 ? ` (comeu ${l.comidas.length})` : ''}${r.virou ? ' · virou dama!' : ''}`;
  e.vez = (1 - e.vez) as 0 | 1;
  if (lancesDamas(e.tab, e.vez).length === 0) {
    e.vencedor = (1 - e.vez) as 0 | 1;
    e.lance += ` · ${nomes[e.vencedor]} ganhou!`;
  } else if (e.semCaptura >= 20) {
    e.vencedor = -1;
    e.lance += ' · Empate (20 lances de dama sem captura).';
  }
  return null;
}

export interface VisaoDamas {
  tab: Tabuleiro;
  vez: 0 | 1 | null;
  vencedor: Damas['vencedor'];
  ultimo: number[] | null;
  lance: string;
  validas: number[][];
  pecas: [number, number];
}

export function visaoDamas(e: Damas, lugar: number | null): VisaoDamas {
  return {
    tab: [...e.tab],
    vez: vezDamas(e),
    vencedor: e.vencedor,
    ultimo: e.ultimo,
    lance: e.lance,
    validas: lugar === null ? [] : validasDamas(e, lugar).map((a) => a.c),
    pecas: [e.tab.filter((p) => p > 0).length, e.tab.filter((p) => p < 0).length],
  };
}

function avaliar(tab: Tabuleiro, lado: 0 | 1): number {
  let s = 0;
  for (let i = 0; i < 64; i++) {
    const p = tab[i];
    if (!p) continue;
    const l = Math.floor(i / 8);
    const v = Math.abs(p) === 2 ? 3.2 : 1 + (p > 0 ? (7 - l) : l) * 0.04;
    s += p > 0 ? v : -v;
  }
  return lado === 0 ? s : -s;
}

function minimax(tab: Tabuleiro, lado: 0 | 1, prof: number, alfa: number, beta: number): number {
  const ls = lancesDamas(tab, lado);
  if (ls.length === 0) return -100;
  if (prof === 0) return avaliar(tab, lado);
  let melhor = -Infinity;
  for (const l of ls) {
    const v = -minimax(executar(tab, l).tab, (1 - lado) as 0 | 1, prof - 1, -beta, -alfa);
    if (v > melhor) melhor = v;
    if (v > alfa) alfa = v;
    if (alfa >= beta) break;
  }
  return melhor;
}

/** Bot: minimax de 3 lances com um pouco de sorte para não jogar sempre igual. */
export function botDamas(e: Damas, lugar: number, r: () => number, profundidade = 3): AcaoDamas {
  const lado = lugar as 0 | 1;
  const ls = lancesDamas(e.tab, lado);
  let melhor = ls[0];
  let mv = -Infinity;
  for (const l of ls) {
    const v = -minimax(executar(e.tab, l).tab, (1 - lado) as 0 | 1, profundidade - 1, -Infinity, Infinity) + r() * 0.15;
    if (v > mv) {
      mv = v;
      melhor = l;
    }
  }
  return { t: 'mover', c: melhor.c };
}
