import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../sinuca';
import {
  aplicarTruco, botTruco, forca, novoTruco, validasTruco, vencedorDaMao, vezTruco, visaoTruco, type Truco,
} from '../jogos/truco';
import { aplicarDomino, botDomino, novoDomino, validasDomino, vezDomino, visaoDomino } from '../jogos/domino';
import { aplicarDamas, botDamas, lancesDamas, novasDamas, vezDamas, type Damas } from '../jogos/damas';

describe('truco', () => {
  it('manilha é a carta seguinte à vira (vira 3 → manilha 4)', () => {
    const vira = 9 * 4; // 3♦
    expect(forca(0 * 4 + 3, vira)).toBe(13); // 4♣ = zap
    expect(forca(0 * 4 + 0, vira)).toBe(10); // 4♦
    expect(forca(9 * 4 + 1, vira)).toBe(9); // 3 comum
  });

  it('desempate das vazas', () => {
    expect(vencedorDaMao([{ time: 0 }, { time: 0 }])).toBe(0);
    expect(vencedorDaMao([{ time: -1 }, { time: 1 }])).toBe(1);
    expect(vencedorDaMao([{ time: 0 }, { time: -1 }])).toBe(0);
    expect(vencedorDaMao([{ time: 1 }, { time: 0 }])).toBe(null);
    expect(vencedorDaMao([{ time: 1 }, { time: 0 }, { time: -1 }])).toBe(1);
    expect(vencedorDaMao([{ time: -1 }, { time: -1 }, { time: -1 }])).toBe(-1);
  });

  it('pedido de truco: aceitar sobe o valor, correr dá os pontos', () => {
    const e = novoTruco(7);
    const l = vezTruco(e)!;
    expect(aplicarTruco(e, l, { t: 'truco' })).toBeNull();
    const resp = vezTruco(e)!;
    expect(resp % 2).not.toBe(l % 2);
    expect(aplicarTruco(e, resp, { t: 'aceitar' })).toBeNull();
    expect(e.valor).toBe(3);
    expect(vezTruco(e)).toBe(l);
    // o mesmo time não pode pedir de novo em seguida
    expect(validasTruco(e, l).some((a) => a.t === 'truco')).toBe(false);
    const f = novoTruco(8);
    const l2 = vezTruco(f)!;
    aplicarTruco(f, l2, { t: 'truco' });
    aplicarTruco(f, vezTruco(f)!, { t: 'correr' });
    expect(f.pontos[l2 % 2]).toBe(1);
  });

  it('não joga fora da vez nem coberta na primeira vaza', () => {
    const e = novoTruco(3);
    const l = vezTruco(e)!;
    expect(aplicarTruco(e, (l + 1) % 4, { t: 'carta', i: 0 })).not.toBeNull();
    expect(aplicarTruco(e, l, { t: 'carta', i: 0, coberta: true })).not.toBeNull();
  });

  it('a visão esconde as mãos dos outros e as cobertas', () => {
    const e = novoTruco(11);
    const v = visaoTruco(e, 0);
    expect(Array.isArray(v.maos[0])).toBe(true);
    expect(v.maos[1]).toBe(3);
    expect(v.maos[2]).toBe(3);
    const s = JSON.stringify(visaoTruco(e, null));
    expect(s).not.toContain(JSON.stringify(e.maos[1]));
  });

  it('bots jogam partidas inteiras até 12 sem travar', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const e: Truco = novoTruco(seed);
      const r = mulberry32(seed);
      let n = 0;
      while (e.vencedor === null && n++ < 5000) {
        const l = vezTruco(e)!;
        expect(aplicarTruco(e, l, botTruco(e, l, r))).toBeNull();
        expect(e.pontos[0] + e.pontos[1]).toBeLessThanOrEqual(24);
      }
      expect(e.vencedor).not.toBeNull();
      expect(e.pontos[e.vencedor!]).toBe(12);
    }
  });
});

describe('dominó', () => {
  it('sai a carroça de 6 e conserva as 28 pedras', () => {
    const e = novoDomino(5);
    const l = vezDomino(e)!;
    expect(e.maos[l].some((p) => p[0] === 6 && p[1] === 6)).toBe(true);
    const v = validasDomino(e, l);
    expect(v).toHaveLength(1);
    expect(aplicarDomino(e, l, v[0])).toBeNull();
    expect(e.linha).toEqual([[6, 6]]);
    expect(e.maos.flat().length + e.linha.length).toBe(28);
  });

  it('a visão só mostra a própria mão', () => {
    const e = novoDomino(9);
    const v = visaoDomino(e, 1);
    expect(Array.isArray(v.maos[1])).toBe(true);
    expect(v.maos[0]).toBe(7);
  });

  it('bots jogam até 50, pontas sempre encaixam', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const e = novoDomino(seed);
      const r = mulberry32(seed);
      let n = 0;
      while (e.vencedor === null && n++ < 5000) {
        const l = vezDomino(e)!;
        expect(aplicarDomino(e, l, botDomino(e, l, r))).toBeNull();
        for (let k = 1; k < e.linha.length; k++) expect(e.linha[k][0]).toBe(e.linha[k - 1][1]);
      }
      expect(e.vencedor).not.toBeNull();
      expect(e.pontos[e.vencedor!]).toBeGreaterThanOrEqual(50);
    }
  });
});

const vazio = (): Damas => ({ ...novasDamas(), tab: new Array(64).fill(0) });
const casa = (n: string) => (8 - Number(n[1])) * 8 + 'abcdefgh'.indexOf(n[0]);

describe('damas', () => {
  it('posição inicial: 12 de cada lado, brancas com 7 lances', () => {
    const e = novasDamas();
    expect(e.tab.filter((p) => p === 1)).toHaveLength(12);
    expect(e.tab.filter((p) => p === -1)).toHaveLength(12);
    expect(lancesDamas(e.tab, 0)).toHaveLength(7);
  });

  it('captura é obrigatória e pedra come para trás', () => {
    const e = vazio();
    e.tab[casa('d4')] = 1;
    e.tab[casa('c3')] = -1; // atrás da branca
    e.tab[casa('h2')] = 1;
    const ls = lancesDamas(e.tab, 0);
    expect(ls).toHaveLength(1);
    expect(ls[0].c).toEqual([casa('d4'), casa('b2')]);
  });

  it('lei da maioria: tem que pegar a sequência que come mais', () => {
    const e = vazio();
    e.tab[casa('a1')] = 1;
    e.tab[casa('b2')] = -1;
    e.tab[casa('d4')] = -1; // a1×c3×e5 come 2
    e.tab[casa('g1')] = 1;
    e.tab[casa('f2')] = -1; // g1×e3 come 1
    const ls = lancesDamas(e.tab, 0);
    // a1×c3×e5 e g1×e3×c5 comem 2; g1×e3 sozinho (1) não vale
    expect(ls.length).toBeGreaterThan(0);
    expect(ls.every((l) => l.comidas.length === 2)).toBe(true);
  });

  it('dama voa e come de longe', () => {
    const e = vazio();
    e.tab[casa('a1')] = 2;
    e.tab[casa('e5')] = -1;
    e.tab[casa('h8')] = -1;
    const ls = lancesDamas(e.tab, 0);
    expect(ls.every((l) => l.comidas.length === 1)).toBe(true);
    expect(ls.map((l) => l.c[1]).sort()).toEqual([casa('f6'), casa('g7')].sort());
  });

  it('vira dama ao terminar na última linha e perde quem fica sem lance', () => {
    const e = vazio();
    e.tab[casa('b7')] = 1;
    e.tab[casa('h8')] = -1;
    e.tab[casa('g7')] = 1; // bloqueia h8 (e f6 impede a captura)
    e.tab[casa('f6')] = 1;
    expect(aplicarDamas(e, 0, { t: 'mover', c: [casa('b7'), casa('a8')] })).toBeNull();
    expect(e.tab[casa('a8')]).toBe(2);
    expect(e.vencedor).toBe(0);
  });

  it('bots terminam a partida', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const e = novasDamas();
      const r = mulberry32(seed);
      let n = 0;
      while (e.vencedor === null && n++ < 400) {
        const l = vezDamas(e)!;
        expect(aplicarDamas(e, l, botDamas(e, l, r, 2))).toBeNull();
      }
      expect(n).toBeLessThan(400);
    }
  });
});
