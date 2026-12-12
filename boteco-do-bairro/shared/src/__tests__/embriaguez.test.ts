import { describe, expect, it } from 'vitest';
import { EMB, avancar, enrolarLingua, fase, ingerir, levarAgua, novaEmbriaguez, type Embriaguez } from '../index';

const rodar = (e: Embriaguez, seg: number, rng = () => 0.99) => {
  const ev: string[] = [];
  for (let t = 0; t < seg; t += 0.5) ev.push(...avancar(e, 0.5, rng));
  return ev;
};

describe('embriaguez', () => {
  it('o álcool sobe aos poucos e depois cai', () => {
    const e = novaEmbriaguez();
    ingerir(e, 'cerveja');
    expect(e.teor).toBe(0);
    rodar(e, 20);
    const pico = e.teor;
    expect(pico).toBeGreaterThan(0.05);
    rodar(e, 200);
    expect(e.teor).toBeLessThan(pico);
  });
  it('comida segura a absorção', () => {
    const a = novaEmbriaguez();
    const b = novaEmbriaguez();
    ingerir(b, 'caldinho');
    ingerir(a, 'cachaca');
    ingerir(b, 'cachaca');
    rodar(a, 6);
    rodar(b, 6);
    expect(b.teor).toBeLessThan(a.teor);
  });
  it('passa pelas fases e apaga se exagerar, acordando de ressaca', () => {
    const e = novaEmbriaguez();
    for (let i = 0; i < 9; i++) ingerir(e, 'cachaca');
    const fases = new Set<string>();
    let ev: string[] = [];
    for (let t = 0; t < 120 && !ev.includes('apagou'); t += 0.5) {
      ev = avancar(e, 0.5, () => 0.99);
      fases.add(fase(e));
    }
    expect(ev).toContain('apagou');
    expect(fases).toContain('bebado');
    expect(fase(e)).toBe('apagado');
    const depois = rodar(e, EMB.tempoApagado + 1);
    expect(depois).toContain('acordou');
    expect(e.ressaca).toBeGreaterThan(0.5);
    expect(e.teor).toBeLessThanOrEqual(EMB.teorAoAcordar);
  });
  it('água na cara acorda quem apagou', () => {
    const e = novaEmbriaguez();
    e.teor = 1;
    e.apagado = 30;
    expect(levarAgua(e)).toBe(true);
    expect(e.apagado).toBe(0);
    expect(e.ressaca).toBe(1);
  });
  it('trebado acaba vomitando', () => {
    const e = novaEmbriaguez();
    e.teor = 0.8;
    e.estomago = 0.1;
    const ev = rodar(e, 40, () => 0.1);
    expect(ev).toContain('vomitou');
    expect(e.estomago).toBeLessThan(0.05);
  });
  it('água baixa o teor e a ressaca', () => {
    const e = novaEmbriaguez();
    e.teor = 0.5;
    e.ressaca = 0.8;
    ingerir(e, 'agua');
    expect(e.teor).toBeLessThan(0.5);
    expect(e.ressaca).toBeLessThan(0.8);
  });
  it('fala enrolada só quando bebe', () => {
    expect(enrolarLingua('bora pro bar', 0.1)).toBe('bora pro bar');
    expect(enrolarLingua('bora pro bar', 0.9, () => 0.01)).toContain('*hic*');
  });
});
