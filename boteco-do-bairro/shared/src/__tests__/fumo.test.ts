import { describe, expect, it } from 'vitest';
import { ALTERNANCIAS_ENROLAR, LIMITE_RASGAR, chanceTosse, duracao, gastarParaEnrolar, novaBolsa, notaEnrolar, notaEspalhar, notaFechar, pegarParaFumar, resultadoEnrolar } from '../fumo';

describe('bolsa', () => {
  it('enrolar gasta 1 tabaco e 1 seda', () => {
    const b = novaBolsa();
    expect(gastarParaEnrolar(b)).toBe(true);
    expect(b.tabaco).toBe(11);
    expect(b.sedas).toBe(19);
  });
  it('sem seda não enrola', () => {
    const b = { ...novaBolsa(), sedas: 0 };
    expect(gastarParaEnrolar(b)).toBe(false);
    expect(b.tabaco).toBe(12);
  });
  it('fuma primeiro o enrolado mais bem feito, depois o do maço', () => {
    const b = novaBolsa();
    b.enrolados.push('torto', 'perfeito');
    expect(pegarParaFumar(b)).toEqual({ tipo: 'enrolado', qualidade: 'perfeito' });
    expect(pegarParaFumar(b)).toEqual({ tipo: 'enrolado', qualidade: 'torto' });
    expect(pegarParaFumar(b)?.tipo).toBe('cigarro');
    expect(b.cigarros).toBe(9);
  });
  it('sem isqueiro não acende', () => {
    expect(pegarParaFumar({ ...novaBolsa(), isqueiro: false })).toBeNull();
  });
  it('novaBolsa não compartilha a lista de enrolados', () => {
    const a = novaBolsa();
    a.enrolados.push('ok');
    expect(novaBolsa().enrolados).toHaveLength(0);
  });
});

describe('minijogo de enrolar', () => {
  it('espalhar: zona do meio é nota máxima; exagerar rasga', () => {
    expect(notaEspalhar(0.6)).toBe(1);
    expect(notaEspalhar(0.3)).toBeGreaterThan(0);
    expect(notaEspalhar(0.3)).toBeLessThan(1);
    expect(notaEspalhar(LIMITE_RASGAR)).toBe(0);
  });
  it('enrolar: terminar rápido vale mais', () => {
    expect(notaEnrolar(ALTERNANCIAS_ENROLAR, 1.5)).toBe(1);
    expect(notaEnrolar(ALTERNANCIAS_ENROLAR, 4)).toBeLessThan(1);
    expect(notaEnrolar(ALTERNANCIAS_ENROLAR / 2, 4)).toBeCloseTo(0.3);
  });
  it('fechar: acertar o meio', () => {
    expect(notaFechar(0.5)).toBe(1);
    expect(notaFechar(0.95)).toBe(0);
  });
  it('resultado', () => {
    expect(resultadoEnrolar([1, 1, 1], () => 0).qualidade).toBe('perfeito');
    expect(resultadoEnrolar([0.7, 0.7, 0.6], () => 0).qualidade).toBe('ok');
    expect(resultadoEnrolar([0.5, 0.5, 0.5], () => 0).qualidade).toBe('torto');
    expect(resultadoEnrolar([0.2, 0.2, 0.2], () => 0).qualidade).toBeNull();
    expect(resultadoEnrolar([0, 1, 1], () => 0, true).frase).toMatch(/Rasgou/);
    // tabaco de menos não é "rasgou"
    expect(resultadoEnrolar([0, 0.2, 0.2], () => 0).frase).not.toMatch(/Rasgou/);
  });
});

describe('fumando', () => {
  it('enrolado perfeito dura mais e faz tossir menos que o torto', () => {
    expect(duracao('enrolado', 'perfeito')).toBeGreaterThan(duracao('enrolado', 'torto'));
    expect(chanceTosse('enrolado', 'perfeito')).toBeLessThan(chanceTosse('enrolado', 'torto'));
  });
});
