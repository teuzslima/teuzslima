import { describe, expect, it } from 'vitest';
import {
  TAM_RAGDOLL,
  empurraoValido,
  gerarSala,
  movimentoPlausivel,
  normalizarSala,
  parceirosDeBrinde,
  sanitizarChat,
  sanitizarNome,
  validarMov,
  validarPoseProp,
} from '../rede';
import { rng } from '../layout';

const movBase = { p: [1, 0, 2], yaw: 0.5, andar: 1, correr: 0, noAr: false, emote: 'acenar', fumando: '', fumar: 0, tosse: 0 };

describe('rede: movimento', () => {
  it('aceita movimento válido e normaliza faixas', () => {
    const m = validarMov({ ...movBase, andar: 3, emote: 'voar' })!;
    expect(m.andar).toBe(1);
    expect(m.emote).toBe('nenhum');
    expect(m.rag).toBeUndefined();
  });
  it('rejeita lixo e números absurdos', () => {
    expect(validarMov(null)).toBeNull();
    expect(validarMov({ ...movBase, p: [1, 2] })).toBeNull();
    expect(validarMov({ ...movBase, p: [1e9, 0, 0] })).toBeNull();
    expect(validarMov({ ...movBase, yaw: NaN })).toBeNull();
    expect(validarMov({ ...movBase, rag: [1, 2, 3] })).toBeNull();
  });
  it('aceita pose de ragdoll com o tamanho certo', () => {
    expect(validarMov({ ...movBase, rag: new Array(TAM_RAGDOLL).fill(0.1) })?.rag).toHaveLength(TAM_RAGDOLL);
  });
  it('detecta teleporte', () => {
    expect(movimentoPlausivel([0, 0, 0], [0.3, 0, 0], 50)).toBe(true);
    expect(movimentoPlausivel([0, 0, 0], [30, 0, 0], 50)).toBe(false);
    expect(movimentoPlausivel([0, 0, 0], [3, 0, 0], 1000)).toBe(true);
  });
});

describe('rede: props', () => {
  it('normaliza o quaternion e rejeita lixo', () => {
    const p = validarPoseProp([1, 2, 3, 0, 0, 0, 1.3])!;
    expect(p[6]).toBeCloseTo(1);
    expect(validarPoseProp([1, 2, 3, 0, 0, 0, 0])).toBeNull();
    expect(validarPoseProp('x')).toBeNull();
  });
});

describe('rede: texto', () => {
  it('nome', () => {
    expect(sanitizarNome('  Zé   da\u0000 Esquina  ')).toBe('Zé da Esquina');
    expect(sanitizarNome('a')).toBe('Visitante');
    expect(sanitizarNome('x'.repeat(40))).toHaveLength(16);
  });
  it('chat', () => {
    expect(sanitizarChat('  bora   pra praça? ')).toBe('bora pra praça?');
    expect(sanitizarChat('   ')).toBeNull();
    expect(sanitizarChat(42)).toBeNull();
    expect(sanitizarChat('a'.repeat(500))!.length).toBe(120);
  });
  it('sala', () => {
    expect(normalizarSala('Caju-Siri-42')).toBe('caju-siri-42');
    expect(normalizarSala('a b')).toBeNull();
    const r = rng(9);
    for (let i = 0; i < 50; i++) expect(normalizarSala(gerarSala(r))).not.toBeNull();
  });
});

describe('rede: interação', () => {
  it('empurrão só de perto', () => {
    expect(empurraoValido([0, 0, 0], [1.5, 0, 0])).toBe(true);
    expect(empurraoValido([0, 0, 0], [5, 0, 0])).toBe(false);
  });
  it('tim-tim com quem brindou perto e junto', () => {
    const eu = { id: 'a', p: [0, 0, 0] as [number, number, number], t: 1000 };
    const outros = [
      { id: 'b', p: [1, 0, 0] as [number, number, number], t: 500 },
      { id: 'c', p: [1, 0, 0] as [number, number, number], t: -2000 },
      { id: 'd', p: [9, 0, 0] as [number, number, number], t: 1000 },
      eu,
    ];
    expect(parceirosDeBrinde(eu, outros)).toEqual(['b']);
  });
});
