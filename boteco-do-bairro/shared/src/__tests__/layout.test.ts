import { describe, expect, it } from 'vitest';
import { BAR_AREA_EXTERNA, CALCADA_FIM, FAROL, LIMITES, POSTES, PRACA, PREDIOS, PROPS, SPAWN_PADRAO, dentro, rng, sobrepoe } from '../layout';

const faixaRuas = [
  { x0: LIMITES.x0, x1: LIMITES.x1, z0: -CALCADA_FIM, z1: CALCADA_FIM },
  { x0: -CALCADA_FIM, x1: CALCADA_FIM, z0: LIMITES.z0, z1: LIMITES.z1 },
];

describe('layout do bairro', () => {
  it('tem entre 6 e 12 casas', () => {
    const casas = PREDIOS.filter((p) => p.tipo === 'casa').length;
    expect(casas).toBeGreaterThanOrEqual(6);
    expect(casas).toBeLessThanOrEqual(12);
  });
  it('tem bar, mercadinho, pensão e base da GCM', () => {
    for (const t of ['bar', 'mercadinho', 'pensao', 'base_gcm', 'casa_show', 'posto']) expect(PREDIOS.some((p) => p.tipo === t)).toBe(true);
  });
  it('ids são únicos', () => {
    expect(new Set(PREDIOS.map((p) => p.id)).size).toBe(PREDIOS.length);
  });
  it('prédios não se sobrepõem', () => {
    for (let i = 0; i < PREDIOS.length; i++)
      for (let j = i + 1; j < PREDIOS.length; j++) expect(sobrepoe(PREDIOS[i], PREDIOS[j]), `${PREDIOS[i].id} x ${PREDIOS[j].id}`).toBe(false);
  });
  it('prédios ficam fora das ruas/calçadas e dentro do bairro', () => {
    for (const p of PREDIOS) {
      for (const f of faixaRuas) expect(sobrepoe(p, f), p.id).toBe(false);
      expect(p.x0 >= LIMITES.x0 && p.x1 <= LIMITES.x1 && p.z0 >= LIMITES.z0 && p.z1 <= LIMITES.z1, p.id).toBe(true);
    }
  });
  it('praça e área externa do bar não invadem prédios', () => {
    for (const p of PREDIOS) {
      expect(sobrepoe(PRACA, p), p.id).toBe(false);
      expect(sobrepoe(BAR_AREA_EXTERNA, p), p.id).toBe(false);
    }
    expect(dentro(PRACA, FAROL.x, FAROL.z, -FAROL.raioBase)).toBe(true);
  });
  it('spawn não nasce dentro de prédio', () => {
    for (const p of PREDIOS) expect(dentro(p, SPAWN_PADRAO.x, SPAWN_PADRAO.z, 0.5)).toBe(false);
  });
  it('postes ficam na calçada', () => {
    for (const p of POSTES) {
      const naCalcadaAvenida = Math.abs(p.z) > 4 && Math.abs(p.z) < CALCADA_FIM;
      const naCalcadaTransversal = Math.abs(p.x) > 4 && Math.abs(p.x) < CALCADA_FIM;
      expect(naCalcadaAvenida || naCalcadaTransversal).toBe(true);
    }
  });
  it('props não nascem dentro de prédios e o layout é determinístico', () => {
    // Bar e mercadinho são ocos (dá para entrar); os outros prédios são maciços no M1.
    const macicos = PREDIOS.filter((b) => b.tipo !== 'bar' && b.tipo !== 'mercadinho' && b.tipo !== 'casa_show' && b.tipo !== 'posto');
    for (const p of PROPS) for (const b of macicos) expect(dentro(b, p.x, p.z), `${p.tipo} em ${b.id}`).toBe(false);
    const a = rng(42);
    const b = rng(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
  it('tem uma viatura virada', () => {
    expect(PROPS.some((p) => p.tipo === 'viatura' && p.tombado)).toBe(true);
  });
});
