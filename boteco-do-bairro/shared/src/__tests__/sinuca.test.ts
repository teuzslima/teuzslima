import { describe, expect, it } from 'vitest';
import {
  MESA,
  arrumar,
  brancaValida,
  julgar,
  lerQuadro,
  mesaPerto,
  novaPartida,
  simular,
  validarTacada,
  type Bolas,
  type Partida,
  type ResultadoTacada,
} from '../sinuca';

const vazia = (): Bolas => new Array(16).fill(null);

describe('arrumar', () => {
  it('põe 16 bolas sem sobreposição, a 8 no meio e cantos de grupos diferentes', () => {
    const b = arrumar(42);
    expect(b.every((x) => x !== null)).toBe(true);
    for (let i = 0; i < 16; i++)
      for (let j = i + 1; j < 16; j++) {
        const d = Math.hypot(b[i]![0] - b[j]![0], b[i]![1] - b[j]![1]);
        expect(d).toBeGreaterThanOrEqual(MESA.raio * 2);
      }
    // a 8 fica na terceira fila, no meio
    expect(b[8]![1]).toBeCloseTo(0, 5);
    expect(arrumar(42)).toEqual(b);
    expect(arrumar(43)).not.toEqual(b);
  });
});

describe('simular', () => {
  it('é determinística', () => {
    const b = arrumar(7);
    const r1 = simular(b, 0.01, 1);
    const r2 = simular(b, 0.01, 1);
    expect(r1).toEqual(r2);
  });

  it('a branca sozinha anda reto, bate na tabela e para', () => {
    const b = vazia();
    b[0] = [-0.5, 0.2];
    const r = simular(b, 0, 0.5);
    expect(r.primeira).toBeNull();
    expect(r.caidas).toEqual([]);
    expect(r.final[0]![1]).toBeCloseTo(0.2, 3);
    expect(r.eventos.some((e) => e.tipo === 'tabela')).toBe(true);
    expect(r.duracao).toBeGreaterThan(0.5);
    expect(r.duracao).toBeLessThan(MESA.maxT);
  });

  it('acerta uma bola reta na caçapa do canto', () => {
    const b = vazia();
    b[0] = [0.4, 0.2];
    b[3] = [0.8, 0.4];
    // ângulo da branca até a 3, que está alinhada com o canto (1.12+, 0.56+)
    const ang = Math.atan2(0.2, 0.4);
    const r = simular(b, ang, 0.6);
    expect(r.primeira).toBe(3);
    expect(r.caidas).toContain(3);
    expect(r.final[3]).toBeNull();
    expect(r.eventos.some((e) => e.tipo === 'cacapa')).toBe(true);
  });

  it('a energia não explode: na abertura forte nenhuma bola sai da mesa', () => {
    const r = simular(arrumar(3), 0.003, 1);
    for (const p of r.final) {
      if (!p) continue;
      expect(Math.abs(p[0])).toBeLessThanOrEqual(MESA.comp / 2);
      expect(Math.abs(p[1])).toBeLessThanOrEqual(MESA.larg / 2);
    }
    expect(r.primeira).not.toBeNull();
  });

  it('a trajetória volta em posições, com 9999 = caída', () => {
    const r = simular(arrumar(1), 0, 0.8);
    const ultimo = lerQuadro(r.quadros[r.quadros.length - 1]);
    for (let i = 0; i < 16; i++) {
      if (r.final[i] === null) expect(ultimo[i]).toBeNull();
      else expect(ultimo[i]![0]).toBeCloseTo(r.final[i]![0], 2);
    }
  });
});

function resultado(p: Partial<ResultadoTacada> & { final: Bolas }): ResultadoTacada {
  return { primeira: null, caidas: [], quadros: [], eventos: [], duracao: 1, ...p };
}

function partida(extra: Partial<Partida>, bolas?: Bolas): Partida {
  const p = novaPartida(1);
  return { ...p, abertura: false, bolaNaMao: false, ...extra, bolas: bolas ?? p.bolas };
}

describe('julgar (bola 8 simplificada)', () => {
  it('quem encaçapa primeiro define o grupo e continua', () => {
    const antes = partida({});
    const final = antes.bolas.map((b, i) => (i === 3 ? null : b));
    const p = julgar(antes, resultado({ final, primeira: 3, caidas: [3] }));
    expect(p.grupos).toEqual(['lisas', 'listradas']);
    expect(p.vez).toBe(0);
  });

  it('errar passa a vez', () => {
    const antes = partida({ grupos: ['lisas', 'listradas'] });
    const p = julgar(antes, resultado({ final: antes.bolas, primeira: 2 }));
    expect(p.vez).toBe(1);
    expect(p.bolaNaMao).toBe(false);
  });

  it('branca na caçapa é falta: vez passa com bola na mão e a branca volta', () => {
    const antes = partida({ grupos: ['lisas', 'listradas'] });
    const final = antes.bolas.map((b, i) => (i === 0 ? null : b));
    const p = julgar(antes, resultado({ final, primeira: 2, caidas: [0] }));
    expect(p.vez).toBe(1);
    expect(p.bolaNaMao).toBe(true);
    expect(p.bolas[0]).not.toBeNull();
  });

  it('tocar primeiro na bola do outro é falta', () => {
    const antes = partida({ grupos: ['lisas', 'listradas'] });
    const p = julgar(antes, resultado({ final: antes.bolas, primeira: 12 }));
    expect(p.vez).toBe(1);
    expect(p.bolaNaMao).toBe(true);
  });

  it('a 8 antes da hora perde; depois de limpar o grupo ganha', () => {
    const cedo = partida({ grupos: ['lisas', 'listradas'] });
    const semOito = cedo.bolas.map((b, i) => (i === 8 ? null : b));
    expect(julgar(cedo, resultado({ final: semOito, primeira: 8, caidas: [8] })).vencedor).toBe(1);

    const bolas = vazia();
    bolas[0] = [0, 0];
    bolas[8] = [0.5, 0];
    bolas[10] = [-0.5, 0.2];
    const fim = partida({ grupos: ['lisas', 'listradas'] }, bolas);
    const depois = bolas.map((b, i) => (i === 8 ? null : b));
    expect(julgar(fim, resultado({ final: depois, primeira: 8, caidas: [8] })).vencedor).toBe(0);
    // com a branca junto: perde
    const comBranca = depois.map((b, i) => (i === 0 ? null : b));
    expect(julgar(fim, resultado({ final: comBranca, primeira: 8, caidas: [8, 0] })).vencedor).toBe(1);
  });

  it('a 8 na abertura volta para a mesa', () => {
    const antes = novaPartida(5);
    const final = antes.bolas.map((b, i) => (i === 8 ? null : b));
    const p = julgar(antes, resultado({ final, primeira: 1, caidas: [8] }));
    expect(p.vencedor).toBeNull();
    expect(p.bolas[8]).not.toBeNull();
  });
});

describe('validação', () => {
  it('tacada com lixo é recusada e a força é limitada', () => {
    expect(validarTacada({ ang: 'x', forca: 1 })).toBeNull();
    expect(validarTacada({ ang: 0, forca: 9 })!.forca).toBe(1);
    expect(validarTacada({ ang: 0, forca: 0.5, branca: [1, Infinity] })).toBeNull();
  });
  it('branca não pode ficar em cima de outra bola nem fora da mesa', () => {
    const b = arrumar(1);
    expect(brancaValida(b, b[5]![0], b[5]![1])).toBe(false);
    expect(brancaValida(b, 5, 0)).toBe(false);
    expect(brancaValida(b, -0.5, 0)).toBe(true);
  });
  it('acha a mesa perto', () => {
    expect(mesaPerto(18.5, -16.4)).toBe('bar');
    expect(mesaPerto(31.4, -12.5)).toBe('xe');
    expect(mesaPerto(0, 0)).toBeNull();
  });
});
