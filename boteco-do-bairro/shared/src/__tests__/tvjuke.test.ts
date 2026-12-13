import { describe, expect, it } from 'vitest';
import { CANAIS, noAr, placar, validarCanais, jogoDaSemente } from '../tv';
import { JUKEBOX, MUSICAS, compasso, ordenarFila, podeFurar, podePedir, radio, votar, type Pedido } from '../jukebox';

describe('TV', () => {
  it('carrega os canais do JSON', () => {
    expect(CANAIS.length).toBeGreaterThanOrEqual(4);
    expect(validarCanais({ canais: [{ id: 'x', nome: 'X', midias: [{ id: 'a', titulo: 'A', tipo: 'invalido', dur: 30 }] }] })).toEqual([]);
  });

  it('todo mundo no mesmo instante vê a mesma mídia e o mesmo offset', () => {
    const t = 1_765_000_000_000;
    const a = noAr('novela', t)!;
    const b = noAr('novela', t)!;
    expect(a).toEqual(b);
    expect(a.offset).toBeGreaterThanOrEqual(0);
    expect(a.offset).toBeLessThan(a.midia.dur);
    // um segundo depois, um segundo a mais (ou começou outra mídia)
    const c = noAr('novela', t + 1000)!;
    if (c.midia.id === a.midia.id) expect(c.offset).toBeCloseTo(a.offset + 1, 5);
    expect(noAr('nao-existe', t)).toBeNull();
  });

  it('o placar só cresce e bate com os gols do jogo no fim', () => {
    const dur = 900;
    let antes = 0;
    for (let s = 0; s < dur; s += 10) {
      const p = placar(1234, s, dur);
      expect(p.casa + p.fora).toBeGreaterThanOrEqual(antes);
      antes = p.casa + p.fora;
      expect(p.minuto).toBeLessThanOrEqual(90);
    }
    const fim = placar(1234, dur - 0.5, dur);
    expect(fim.casa + fim.fora).toBe(jogoDaSemente(1234).gols.length);
    expect(fim.fim).toBe(true);
    expect(placar(1234, 450, dur).intervalo).toBe(true);
  });
});

describe('Jukebox', () => {
  const ped = (n: number, extra: Partial<Pedido> = {}): Pedido => ({ n, musica: MUSICAS[n % MUSICAS.length].id, por: `p${n}`, nome: `P${n}`, votos: [], furou: 0, ordem: n, ...extra });

  it('ordem: quem furou, depois votos, depois chegada', () => {
    const f = [ped(1), ped(2, { votos: ['a', 'b'] }), ped(3, { furou: 2 }), ped(4, { furou: 1 }), ped(5, { votos: ['a'] })];
    expect(ordenarFila(f).map((p) => p.n)).toEqual([4, 3, 2, 5, 1]);
  });

  it('pedido: música existe, fila e limite por pessoa, dinheiro', () => {
    expect(podePedir([], 'nao-tem', 'a', 1000).ok).toBe(false);
    expect(podePedir([], MUSICAS[0].id, 'a', 50).ok).toBe(false);
    expect(podePedir([], MUSICAS[0].id, 'a', 1000).ok).toBe(true);
    const fila = [ped(1, { por: 'a' }), ped(2, { por: 'a' })];
    expect(podePedir(fila, MUSICAS[5].id, 'a', 1000).ok).toBe(false);
    expect(podePedir(fila, MUSICAS[1].id, 'b', 1000).ok).toBe(false); // repetida
    const cheia = Array.from({ length: JUKEBOX.maxFila }, (_, i) => ped(i));
    expect(podePedir(cheia, MUSICAS[0].id, 'z', 1000).ok).toBe(false);
  });

  it('voto liga e desliga; não vota no próprio', () => {
    const fila = [ped(1, { por: 'a' })];
    expect(votar(fila, 1, 'a').ok).toBe(false);
    expect(votar(fila, 1, 'b').ok).toBe(true);
    expect(fila[0].votos).toEqual(['b']);
    votar(fila, 1, 'b');
    expect(fila[0].votos).toEqual([]);
    expect(votar(fila, 99, 'b').ok).toBe(false);
  });

  it('furar custa e só uma vez', () => {
    expect(podeFurar([ped(1)], 1, 100).ok).toBe(false);
    expect(podeFurar([ped(1)], 1, 1000).ok).toBe(true);
    expect(podeFurar([ped(1, { furou: 3 })], 1, 1000).ok).toBe(false);
  });

  it('rádio do bar: depende só do relógio', () => {
    const r = radio(1_765_000_000_000);
    expect(radio(1_765_000_000_000)).toEqual(r);
    expect(r.inicio).toBeLessThanOrEqual(1_765_000_000_000);
  });

  it('a composição é determinística e tem melodia, baixo e percussão', () => {
    for (const m of MUSICAS) {
      const c = compasso(m, 5);
      expect(compasso(m, 5)).toEqual(c);
      expect(c.some((n) => n.v === 'mel')).toBe(true);
      expect(c.some((n) => n.v === 'baixo')).toBe(true);
      expect(c.some((n) => n.v === 'bumbo')).toBe(true);
      expect(c.every((n) => n.t >= 20 && n.t < 24)).toBe(true);
    }
  });
});
