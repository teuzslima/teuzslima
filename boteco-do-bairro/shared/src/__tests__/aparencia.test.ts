import { describe, expect, it } from 'vitest';
import { aparenciaAleatoria, validarAparencia } from '../aparencia';
import { rng } from '../layout';

describe('aparência', () => {
  it('aparências aleatórias são sempre válidas', () => {
    const r = rng(42);
    for (let i = 0; i < 200; i++) {
      const a = aparenciaAleatoria(r);
      expect(validarAparencia(a)).toEqual(a);
    }
  });

  it('rejeita dados estranhos vindos da rede', () => {
    const a = aparenciaAleatoria(rng(1));
    expect(validarAparencia(null)).toBeNull();
    expect(validarAparencia({ ...a, pele: 'red; background:url(x)' })).toBeNull();
    expect(validarAparencia({ ...a, estiloCabelo: 'moicano-gigante' })).toBeNull();
    expect(validarAparencia({ ...a, numero: 1000 })).toBeNull();
    expect(validarAparencia({ ...a, chapeu: 'coroa' })).toBeNull();
  });

  it('descarta campos extras', () => {
    const a = aparenciaAleatoria(rng(3));
    expect(validarAparencia({ ...a, hack: 1 })).toEqual(a);
  });
});
