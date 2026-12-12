import { describe, expect, it } from 'vitest';
import {
  CARTEIRA_INICIAL, LIMITE_CONTA, VALOR_CASCO, comprar, consumir, devolverCascos, formatarDinheiro, horaDoJogo,
  lerComandoPix, lojaPerto, noBar, novoPerfil, precoItem, rachar, validarBolsa, validarPix, LOJAS,
} from '../index';

describe('dinheiro', () => {
  it('formata em B$ com centavos', () => {
    expect(formatarDinheiro(1250)).toBe('B$ 12,50');
    expect(formatarDinheiro(123456)).toBe('B$ 1.234,56');
    expect(formatarDinheiro(-50)).toBe('-B$ 0,50');
  });
});

describe('compra', () => {
  it('compra cerveja no bar e desconta', () => {
    const p = novoPerfil();
    const r = comprar(p, 'bar', 'cerveja');
    expect(r.ok).toBe(true);
    expect(p.carteira).toBe(CARTEIRA_INICIAL - 900);
    expect(p.bolsa.itens.cerveja).toBe(1);
  });
  it('não vende o que a loja não tem', () => {
    expect(comprar(novoPerfil(), 'mercadinho', 'cachaca').ok).toBe(false);
  });
  it('sem dinheiro não compra e não mexe na bolsa', () => {
    const p = novoPerfil();
    p.carteira = 100;
    expect(comprar(p, 'bar', 'cerveja').ok).toBe(false);
    expect(p.bolsa.itens.cerveja ?? 0).toBe(0);
  });
  it('pendura na conta sem tirar da carteira e respeita o limite', () => {
    const p = novoPerfil();
    p.carteira = 0;
    const r = comprar(p, 'bar', 'cerveja', { naConta: true, contaAtual: 0 });
    expect(r).toMatchObject({ ok: true, preco: 900 });
    expect(p.carteira).toBe(0);
    expect(comprar(p, 'bar', 'cerveja', { naConta: true, contaAtual: LIMITE_CONTA - 100 }).ok).toBe(false);
  });
  it('dia de jogo deixa a cerveja do bar mais cara', () => {
    expect(precoItem('bar', 'cerveja', true)).toBeGreaterThan(precoItem('bar', 'cerveja', false)!);
    expect(precoItem('bar', 'agua', true)).toBe(precoItem('bar', 'agua', false));
    expect(horaDoJogo(21 * 60 + 30)).toBe(true);
    expect(horaDoJogo(20 * 60)).toBe(false);
  });
  it('respeita limites da bolsa e não vende isqueiro repetido', () => {
    const p = novoPerfil();
    p.bolsa.cigarros = 35;
    expect(comprar(p, 'mercadinho', 'maco').ok).toBe(false);
    expect(comprar(p, 'mercadinho', 'isqueiro').ok).toBe(false);
  });
});

describe('consumo e cascos', () => {
  it('cerveja vira casco, que volta como dinheiro', () => {
    const p = novoPerfil();
    comprar(p, 'bar', 'cerveja');
    expect(consumir(p, 'cerveja').ok).toBe(true);
    expect(p.bolsa.itens.cerveja).toBe(0);
    expect(p.bolsa.itens.casco).toBe(1);
    expect(consumir(p, 'cerveja').ok).toBe(false);
    const antes = p.carteira;
    expect(devolverCascos(p).ok).toBe(true);
    expect(p.carteira).toBe(antes + VALOR_CASCO);
  });
  it('não consome item que não existe', () => {
    expect(consumir(novoPerfil(), 'maco').ok).toBe(false);
  });
});

describe('rachar e pix', () => {
  it('racha em partes iguais e o resto dos centavos fecha', () => {
    const r = rachar(1001, [5000, 5000, 5000]);
    expect(r.pagos.reduce((a, b) => a + b)).toBe(1001);
    expect(r.resto).toBe(0);
  });
  it('quem não tem paga o que tem e o resto fica pendurado', () => {
    const r = rachar(1000, [5000, 100]);
    expect(r.pagos).toEqual([500, 100]);
    expect(r.resto).toBe(400);
  });
  it('lê o comando de pix e valida', () => {
    expect(lerComandoPix('/pix Beto 12,50')).toEqual({ nome: 'Beto', centavos: 1250 });
    expect(lerComandoPix('/pix Maria Clara 3')).toEqual({ nome: 'Maria Clara', centavos: 300 });
    expect(lerComandoPix('/pix Beto')).toBeNull();
    expect(validarPix(1250, 1000).ok).toBe(false);
    expect(validarPix(-5, 1000).ok).toBe(false);
    expect(validarPix(1.5, 1000).ok).toBe(false);
    expect(validarPix(500, 1000).ok).toBe(true);
  });
});

describe('lugares', () => {
  it('acha o balcão de cada loja', () => {
    expect(lojaPerto(LOJAS.bar.balcao.x, LOJAS.bar.balcao.z)).toBe('bar');
    expect(lojaPerto(LOJAS.mercadinho.balcao.x, LOJAS.mercadinho.balcao.z + 1)).toBe('mercadinho');
    expect(lojaPerto(0, 0)).toBeNull();
    expect(noBar(16, -9)).toBe(true);
    expect(noBar(30, 20)).toBe(false);
  });
});

describe('validarBolsa', () => {
  it('limpa lixo e mantém o que é válido', () => {
    const b = validarBolsa({ cigarros: 999, tabaco: 'x', enrolados: ['ok', 'hack'], itens: { cerveja: 3, foguete: 9, casco: 2 } });
    expect(b.cigarros).toBe(40);
    expect(b.enrolados).toEqual(['ok']);
    expect(b.itens).toEqual({ cerveja: 3, casco: 2 });
  });
});
