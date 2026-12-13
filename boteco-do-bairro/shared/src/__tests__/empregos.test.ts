import { describe, expect, it } from 'vitest';
import {
  EMPREGOS,
  Expediente,
  LOJAS,
  MULTA_SEM_LICENCA,
  MULTA_AVIAOZINHO,
  TEMPO_XADREZ,
  PRECO_LICENCA,
  nivel,
  pagamentoServir,
  qualidadeCopo,
  type GanchosExpediente,
  type PessoaCtx,
} from '../index';

function montar(carteiraInicial = 10_000) {
  const carteira = new Map<string, number>();
  const bolsa = new Map<string, string[]>();
  const msgs: { id: string; ok: boolean; msg: string }[] = [];
  const radio: string[] = [];
  const acordados: string[] = [];
  const presos: [string, boolean][] = [];
  const g: GanchosExpediente = {
    pagar: (id, v) => carteira.set(id, (carteira.get(id) ?? carteiraInicial) + v),
    cobrar: (id, v) => {
      const c = carteira.get(id) ?? carteiraInicial;
      if (c < v) return false;
      carteira.set(id, c - v);
      return true;
    },
    darItem: (id, item) => bolsa.set(id, [...(bolsa.get(id) ?? []), item]),
    acordar: (id) => acordados.push(id),
    responder: (id, ok, msg) => msgs.push({ id, ok, msg }),
    radio: (_e, t) => radio.push(t),
    mudou: () => {},
    detido: (id, p) => presos.push([id, p]),
  };
  const ex = new Expediente(g, 42);
  const cart = (id: string) => carteira.get(id) ?? carteiraInicial;
  return { ex, carteira: cart, bolsa, msgs, radio, acordados, presos };
}

const em = (id: string, x: number, z: number, apagado = false): PessoaCtx => ({ id, nome: id, x, z, apagado });
const ponto = (e: keyof typeof EMPREGOS) => EMPREGOS[e].ponto;

describe('regras dos empregos', () => {
  it('nível sobe com XP', () => {
    expect(nivel(0)).toBe(1);
    expect(nivel(60)).toBe(2);
    expect(nivel(240)).toBe(3);
  });
  it('copo: ponto certo vale mais que transbordar', () => {
    expect(qualidadeCopo(0.86)).toBe(1);
    expect(qualidadeCopo(0.5)).toBe(0);
    expect(qualidadeCopo(1.1)).toBe(0);
    expect(qualidadeCopo(0.9)).toBeGreaterThan(0.5);
  });
  it('gorjeta cai com a demora', () => {
    expect(pagamentoServir(0, 1, 10, false).gorjeta).toBeGreaterThan(pagamentoServir(0, 1, 100, false).gorjeta);
  });
});

describe('expediente', () => {
  it('ponto só no lugar certo e alterna', () => {
    const { ex, msgs } = montar();
    ex.entrar('a');
    ex.acao('a', { acao: 'ponto', emprego: 'garcom' }, [em('a', 0, 0)]);
    expect(ex.trab.get('a')!.emprego).toBeNull();
    expect(msgs.at(-1)!.ok).toBe(false);
    const p = ponto('garcom');
    ex.acao('a', { acao: 'ponto', emprego: 'garcom' }, [em('a', p.x, p.z)]);
    expect(ex.trab.get('a')!.emprego).toBe('garcom');
    ex.acao('a', { acao: 'ponto' }, [em('a', p.x, p.z)]);
    expect(ex.trab.get('a')!.emprego).toBeNull();
  });

  it('garçom: freguês pede, copo, entrega e recebe', () => {
    const { ex, carteira } = montar();
    ex.entrar('g');
    const p = ponto('garcom');
    ex.acao('g', { acao: 'ponto', emprego: 'garcom' }, [em('g', p.x, p.z)]);
    let t = 0;
    for (let i = 0; i < 400 && !ex.tarefas.some((x) => x.tipo === 'servir'); i++) ex.tique(0.25, (t += 250), [em('g', p.x, p.z)]);
    const tf = ex.tarefas.find((x) => x.tipo === 'servir')!;
    expect(tf).toBeTruthy();
    const balcao = LOJAS.bar.balcao;
    ex.acao('g', { acao: 'pegar' }, [em('g', balcao.x, balcao.z)]);
    expect(ex.trab.get('g')!.mini?.tipo).toBe('copo');
    // rápido demais é recusado
    ex.acao('g', { acao: 'mini', qualidade: 1 }, [em('g', balcao.x, balcao.z)]);
    expect(ex.trab.get('g')!.bandeja).toBeNull();
    ex.acao('g', { acao: 'pegar' }, [em('g', balcao.x, balcao.z)]);
    ex.tique(0.25, (t += 1200), [em('g', balcao.x, balcao.z)]);
    ex.acao('g', { acao: 'mini', qualidade: 1 }, [em('g', balcao.x, balcao.z)]);
    expect(ex.trab.get('g')!.bandeja?.item).toBe(tf.item);
    const npc = ex.npcs.find((n) => n.id === tf.npcs[0])!;
    // longe não entrega
    ex.acao('g', { acao: 'entregar' }, [em('g', balcao.x, balcao.z)]);
    expect(ex.trab.get('g')!.bandeja).not.toBeNull();
    ex.acao('g', { acao: 'entregar' }, [em('g', npc.x + 0.8, npc.z)]);
    expect(ex.trab.get('g')!.bandeja).toBeNull();
    expect(ex.tarefas.includes(tf)).toBe(false);
    expect(carteira('g')).toBeGreaterThan(10_000);
    expect(ex.trab.get('g')!.xp.garcom).toBeGreaterThan(0);
  });

  it('jogador pede ao garçom, paga antes e recebe a bebida', () => {
    const { ex, carteira, bolsa } = montar();
    ex.entrar('g');
    ex.entrar('c');
    const p = ponto('garcom');
    ex.acao('g', { acao: 'ponto', emprego: 'garcom' }, [em('g', p.x, p.z)]);
    const mesa = { x: 15.5, z: -9.6 };
    ex.acao('c', { acao: 'pedir', item: 'cerveja' }, [em('g', p.x, p.z), em('c', mesa.x, mesa.z)]);
    expect(carteira('c')).toBeLessThan(10_000);
    const balcao = LOJAS.bar.balcao;
    ex.acao('g', { acao: 'pegar' }, [em('g', balcao.x, balcao.z)]);
    ex.tique(0.1, 5000, []);
    ex.acao('g', { acao: 'mini', qualidade: 0.9 }, [em('g', balcao.x, balcao.z)]);
    ex.acao('g', { acao: 'entregar' }, [em('g', mesa.x + 1, mesa.z), em('c', mesa.x, mesa.z)]);
    expect(bolsa.get('c')).toEqual(['cerveja']);
  });

  it('guarda: confusão aparece no rádio e é acalmada no papo', () => {
    const { ex, radio, carteira } = montar();
    ex.entrar('q');
    const p = ponto('gcm');
    ex.acao('q', { acao: 'ponto', emprego: 'gcm' }, [em('q', p.x, p.z)]);
    let t = 0;
    for (let i = 0; i < 1000 && !ex.tarefas.some((x) => x.tipo === 'confusao'); i++) ex.tique(0.25, (t += 250), [em('q', p.x, p.z)]);
    const tf = ex.tarefas.find((x) => x.tipo === 'confusao')!;
    expect(tf).toBeTruthy();
    expect(radio.some((r) => r.includes('QAP'))).toBe(true);
    // deixa os dois chegarem
    for (let i = 0; i < 200; i++) ex.tique(0.25, (t += 250), [em('q', p.x, p.z)]);
    expect(tf.npcs.every((id) => ex.npcs.find((n) => n.id === id)!.estado === 'discutindo')).toBe(true);
    ex.acao('q', { acao: 'acalmar' }, [em('q', tf.x, tf.z + 1)]);
    const mini = ex.trab.get('q')!.mini!;
    expect(mini.seq.length).toBe(5);
    ex.tique(0.1, (t += 2000), []);
    ex.acao('q', { acao: 'mini', qualidade: 1 }, [em('q', tf.x, tf.z + 1)]);
    expect(ex.tarefas.includes(tf)).toBe(false);
    expect(carteira('q')).toBeGreaterThan(10_000);
  });

  it('guarda acorda jogador apagado', () => {
    const { ex, acordados } = montar();
    ex.entrar('q');
    ex.entrar('b');
    const p = ponto('gcm');
    ex.acao('q', { acao: 'ponto', emprego: 'gcm' }, [em('q', p.x, p.z)]);
    const gente = [em('q', 20, 15), em('b', 20.5, 15, true)];
    ex.tique(0.25, 1000, gente);
    expect(ex.tarefas.some((x) => x.tipo === 'acordar' && x.jogador === 'b')).toBe(true);
    ex.acao('q', { acao: 'acordar' }, gente);
    expect(acordados).toEqual(['b']);
  });

  it('ambulante sem licença: advertência e depois multa', () => {
    const { ex, carteira, msgs } = montar();
    ex.entrar('q');
    ex.entrar('v');
    ex.acao('q', { acao: 'ponto', emprego: 'gcm' }, [em('q', ponto('gcm').x, ponto('gcm').z)]);
    ex.acao('v', { acao: 'ponto', emprego: 'ambulante' }, [em('v', ponto('ambulante').x, ponto('ambulante').z)]);
    const gente = [em('q', 20, 6), em('v', 20.6, 6)];
    ex.tique(0.1, 1000, gente);
    ex.acao('q', { acao: 'fiscalizar', alvo: 'v' }, gente);
    expect(ex.trab.get('v')!.advertencias).toBe(1);
    expect(ex.trab.get('v')!.emprego).toBe('ambulante');
    ex.acao('q', { acao: 'fiscalizar', alvo: 'v' }, gente); // cedo demais
    expect(ex.trab.get('v')!.advertencias).toBe(1);
    ex.tique(0.1, 70_000, gente);
    ex.acao('q', { acao: 'fiscalizar', alvo: 'v' }, gente);
    expect(ex.trab.get('v')!.emprego).toBeNull();
    expect(carteira('v')).toBe(10_000 - MULTA_SEM_LICENCA);
    expect(msgs.some((m) => m.id === 'v' && m.msg.includes('recolhido'))).toBe(true);
    // carrinho bloqueado
    ex.acao('v', { acao: 'ponto', emprego: 'ambulante' }, [em('v', ponto('ambulante').x, ponto('ambulante').z)]);
    expect(ex.trab.get('v')!.emprego).toBeNull();
  });

  it('ambulante com licença vende a NPC e a jogador; guarda confere e libera', () => {
    const { ex, carteira, bolsa } = montar();
    ex.entrar('q');
    ex.entrar('v');
    ex.entrar('c');
    const base = ponto('gcm');
    ex.acao('v', { acao: 'licenca' }, [em('v', base.x, base.z)]);
    expect(carteira('v')).toBe(10_000 - PRECO_LICENCA);
    ex.acao('q', { acao: 'ponto', emprego: 'gcm' }, [em('q', base.x, base.z)]);
    ex.acao('v', { acao: 'ponto', emprego: 'ambulante' }, [em('v', ponto('ambulante').x, ponto('ambulante').z)]);
    const gente = () => [em('q', 20, 6), em('v', 20.6, 6), em('c', 21.4, 6)];
    ex.tique(0.1, 1000, gente());
    ex.acao('q', { acao: 'fiscalizar', alvo: 'v' }, gente());
    expect(ex.trab.get('v')!.advertencias).toBe(0);
    // jogador compra
    ex.acao('c', { acao: 'comprar', vendedor: 'v', produto: 'milho' }, gente());
    expect(bolsa.get('c')).toEqual(['milho']);
    expect(carteira('c')).toBe(10_000 - 500);
    // NPC vem comprar
    let t = 1000;
    let n;
    for (let i = 0; i < 2000 && !(n = ex.npcs.find((x) => x.estado === 'comprando')); i++) ex.tique(0.25, (t += 250), gente());
    expect(n).toBeTruthy();
    const antes = carteira('v');
    const errado = ['milho', 'pipoca', 'picole'].find((p) => p !== n!.quer)!;
    ex.acao('v', { acao: 'vender', npc: n!.id, produto: errado }, gente());
    expect(carteira('v')).toBe(antes);
    ex.acao('v', { acao: 'vender', npc: n!.id, produto: n!.quer }, gente());
    expect(carteira('v')).toBeGreaterThan(antes);
  });

  it('pedido de jogador não entregue é estornado', () => {
    const { ex, carteira } = montar();
    ex.entrar('g');
    ex.entrar('c');
    ex.acao('g', { acao: 'ponto', emprego: 'garcom' }, [em('g', ponto('garcom').x, ponto('garcom').z)]);
    ex.acao('c', { acao: 'pedir', item: 'refri' }, [em('g', 20, -15), em('c', 15.5, -9.6)]);
    expect(carteira('c')).toBeLessThan(10_000);
    ex.tique(0.25, 200_000, [em('c', 15.5, -9.6)]);
    expect(carteira('c')).toBe(10_000);
  });

  it('um precisa do outro: sala de 4 com três empregos', () => {
    // garçom serve a GCM, GCM fiscaliza o ambulante, ambulante vende ao garçom
    const { ex, bolsa } = montar();
    for (const id of ['g', 'q', 'v', 'x']) ex.entrar(id);
    ex.acao('g', { acao: 'ponto', emprego: 'garcom' }, [em('g', ponto('garcom').x, ponto('garcom').z)]);
    ex.acao('q', { acao: 'ponto', emprego: 'gcm' }, [em('q', ponto('gcm').x, ponto('gcm').z)]);
    ex.acao('v', { acao: 'ponto', emprego: 'ambulante' }, [em('v', ponto('ambulante').x, ponto('ambulante').z)]);
    expect(ex.deServico('garcom')).toEqual(['g']);
    expect(ex.deServico('gcm')).toEqual(['q']);
    expect(ex.deServico('ambulante')).toEqual(['v']);
    ex.acao('g', { acao: 'comprar', vendedor: 'v', produto: 'pipoca' }, [em('g', 20, 6), em('v', 20.5, 6)]);
    expect(bolsa.get('g')).toEqual(['pipoca']);
  });

  it('sair limpa tudo', () => {
    const { ex } = montar();
    ex.entrar('c');
    ex.entrar('g');
    ex.acao('g', { acao: 'ponto', emprego: 'garcom' }, [em('g', ponto('garcom').x, ponto('garcom').z)]);
    ex.acao('c', { acao: 'pedir', item: 'agua' }, [em('g', 20, -15), em('c', 15.5, -9.6)]);
    expect(ex.tarefas.length).toBe(1);
    ex.sair('c');
    expect(ex.tarefas.length).toBe(0);
    ex.sair('g');
    expect(ex.deServico('garcom')).toEqual([]);
  });

  it('aviãozinho entrega a encomenda, e a denúncia vai pro rádio da guarda', () => {
    const { ex, carteira, radio } = montar();
    ex.entrar('a');
    ex.entrar('q');
    const pa = ponto('aviaozinho');
    ex.acao('q', { acao: 'ponto', emprego: 'gcm' }, [em('q', ponto('gcm').x, ponto('gcm').z)]);
    ex.acao('a', { acao: 'ponto', emprego: 'aviaozinho' }, [em('a', pa.x, pa.z)]);
    ex.acao('a', { acao: 'encomenda' }, [em('a', pa.x, pa.z)]);
    expect(ex.trab.get('a')!.carga).toBe(3);
    let t = 0;
    for (let k = 0; k < 3; k++) {
      const tf = ex.tarefas.find((x) => x.tipo === 'entrega' && x.pega === 'a')!;
      expect(tf).toBeTruthy();
      for (let i = 0; i < 400 && ex.npcs.find((n) => n.id === tf.npcs[0])!.estado !== 'esperando'; i++) ex.tique(0.25, (t += 250), []);
      const n = ex.npcs.find((x) => x.id === tf.npcs[0])!;
      ex.acao('a', { acao: 'entregar' }, [em('a', n.x + 0.5, n.z)]);
    }
    expect(ex.trab.get('a')!.carga).toBe(0);
    expect(carteira('a')).toBeGreaterThan(10_000 + 1500);
    expect(ex.tarefas.some((x) => x.tipo === 'entrega')).toBe(false);
    // com 3 entregas e 50% de chance, a semente 42 gera pelo menos uma denúncia
    expect(radio.some((r) => r.includes('Denúncia'))).toBe(true);
  });

  it('guarda aborda: com encomenda é xadrez e multa; de bolso vazio, segue', () => {
    const { ex, carteira, presos } = montar();
    for (const id of ['a', 'q', 'c']) ex.entrar(id);
    const pa = ponto('aviaozinho');
    ex.acao('q', { acao: 'ponto', emprego: 'gcm' }, [em('q', ponto('gcm').x, ponto('gcm').z)]);
    ex.acao('a', { acao: 'ponto', emprego: 'aviaozinho' }, [em('a', pa.x, pa.z)]);
    const gente = [em('q', 0, 5), em('a', 0.8, 5), em('c', -0.8, 5)];
    ex.tique(0.1, 1000, gente);
    // aviãozinho sem nada no bolso e cidadão comum: liberados
    ex.acao('q', { acao: 'abordar', alvo: 'a' }, gente);
    ex.acao('q', { acao: 'abordar', alvo: 'c' }, gente);
    expect(presos).toEqual([]);
    // pega a encomenda e é abordado de novo (depois do intervalo)
    ex.acao('a', { acao: 'encomenda' }, [em('a', pa.x, pa.z)]);
    ex.tique(0.1, 60_000, gente);
    const antesQ = carteira('q');
    ex.acao('q', { acao: 'abordar', alvo: 'a' }, gente);
    expect(presos).toEqual([['a', true]]);
    expect(carteira('a')).toBe(10_000 - MULTA_AVIAOZINHO);
    expect(carteira('q')).toBeGreaterThan(antesQ);
    expect(ex.trab.get('a')!.carga).toBe(0);
    expect(ex.trab.get('a')!.emprego).toBeNull();
    expect(ex.trab.get('a')!.passagens).toBe(1);
    expect(ex.detidos()).toEqual(['a']);
    // detido não bate ponto
    ex.acao('a', { acao: 'ponto', emprego: 'garcom' }, [em('a', ponto('garcom').x, ponto('garcom').z)]);
    expect(ex.trab.get('a')!.emprego).toBeNull();
    ex.tique(0.1, 60_000 + TEMPO_XADREZ + 10, gente);
    expect(presos.at(-1)).toEqual(['a', false]);
    expect(ex.detidos()).toEqual([]);
  });
});
