import { describe, expect, it } from 'vitest';
import { CARTEIRA_INICIAL, comprar, novaBolsa, pertoDoBalcao, BALCAO_MERCADINHO } from '../index';

describe('loja do mercadinho', () => {
  it('compra maço e desconta da carteira', () => {
    const b = novaBolsa();
    const r = comprar(CARTEIRA_INICIAL, b, 'maco');
    expect(r.ok).toBe(true);
    expect(r.carteira).toBe(CARTEIRA_INICIAL - 12);
    expect(b.cigarros).toBe(20);
  });
  it('sem dinheiro não compra e não mexe na bolsa', () => {
    const b = novaBolsa();
    const r = comprar(2, b, 'tabaco');
    expect(r.ok).toBe(false);
    expect(r.carteira).toBe(2);
    expect(b.tabaco).toBe(novaBolsa().tabaco);
  });
  it('respeita o limite da bolsa e não vende isqueiro repetido', () => {
    const b = novaBolsa();
    b.cigarros = 35;
    expect(comprar(100, b, 'maco').ok).toBe(false);
    expect(comprar(100, b, 'isqueiro').ok).toBe(false);
    b.isqueiro = false;
    expect(comprar(100, b, 'isqueiro')).toMatchObject({ ok: true, carteira: 96 });
  });
  it('sabe quando está no balcão', () => {
    expect(pertoDoBalcao(BALCAO_MERCADINHO.x, BALCAO_MERCADINHO.z + 1)).toBe(true);
    expect(pertoDoBalcao(0, 0)).toBe(false);
  });
});
