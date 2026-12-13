import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import { matchMaker, type Server } from '@colyseus/core';
import { CARTEIRA_INICIAL, EMPREGOS, MULTA_AVIAOZINHO, PRECO_LICENCA, XADREZ, JUKEBOX, LOJAS, MESAS_JOGO, MESAS_SINUCA, type InfoMesaJogo, MSG, MUSICAS, SALA, TAM_RAGDOLL, type Partida } from '@boteco/shared';
import { iniciarServidor } from '../servidor';
import { JsonRepo } from '../repo';
import type { BairroRoom } from '../rooms/BairroRoom';

const PORTA = 2601;
let server: Server;
const url = `ws://localhost:${PORTA}`;
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const entrar = (sala: string, nome: string, token?: string): Promise<Room> => new Client(url).joinOrCreate(SALA.nome, { sala, nome, token });
const sala = (r: Room) => matchMaker.getLocalRoomById(r.roomId) as unknown as BairroRoom;
const mov = (p: [number, number, number], extra: object = {}) => ({ p, yaw: 0, andar: 0, correr: 0, noAr: false, emote: 'nenhum', fumando: '', fumar: 0, tosse: 0, ...extra });

beforeAll(async () => {
  server = await iniciarServidor(PORTA, true, new JsonRepo(null));
});
afterAll(async () => {
  await server.gracefullyShutdown(false);
});

describe('BairroRoom', () => {
  it('separa salas pelo código e sincroniza jogadores', async () => {
    const a = await entrar('caju-1', 'Ana');
    const b = await entrar('caju-1', 'Beto');
    const c = await entrar('outra-sala', 'Caio');
    expect(a.roomId).toBe(b.roomId);
    expect(c.roomId).not.toBe(a.roomId);
    a.send(MSG.mov, mov([17.5, 0.15, -5.5], { emote: 'dancar' }));
    await espera(200);
    const ja = b.state.jogadores.get(a.sessionId);
    expect(ja.nome).toBe('Ana');
    expect(ja.x).toBeCloseTo(17.5);
    expect(ja.emote).toBe('dancar');
    expect(JSON.parse(ja.aparencia).pele).toMatch(/^#/);
    await Promise.all([a.leave(), b.leave(), c.leave()]);
  });

  it('ignora teleporte e replica o ragdoll', async () => {
    const a = await entrar('caju-2', 'Ana');
    const b = await entrar('caju-2', 'Beto');
    a.send(MSG.mov, mov([17, 0.15, -5]));
    await espera(120);
    a.send(MSG.mov, mov([17 + 80, 0.15, -5], { rag: new Array(TAM_RAGDOLL).fill(1) }));
    await espera(200);
    const ja = b.state.jogadores.get(a.sessionId);
    expect(ja.x).toBeCloseTo(17);
    expect(ja.caido).toBe(true);
    expect(ja.rag.length).toBe(TAM_RAGDOLL);
    // respawn de verdade: a posição nova se mantém coerente e o servidor aceita
    for (let i = 0; i < 8; i++) {
      a.send(MSG.mov, mov([97, 0.15, -5 + i * 0.05]));
      await espera(100);
    }
    await espera(100);
    expect(b.state.jogadores.get(a.sessionId).x).toBeCloseTo(97);
    await Promise.all([a.leave(), b.leave()]);
  });

  it('chat e empurrão chegam limpos', async () => {
    const a = await entrar('caju-3', 'Ana');
    const b = await entrar('caju-3', 'Beto');
    const chats: unknown[] = [];
    const empurroes: unknown[] = [];
    b.onMessage(MSG.chat, (m) => chats.push(m));
    b.onMessage(MSG.empurrao, (m) => empurroes.push(m));
    b.onMessage(MSG.aviso, () => {});
    a.onMessage(MSG.chat, () => {});
    a.onMessage(MSG.aviso, () => {});
    a.send(MSG.mov, mov([17, 0.15, -5]));
    b.send(MSG.mov, mov([18, 0.15, -5]));
    await espera(150);
    a.send(MSG.chat, '  bora   tomar uma\u0000  ');
    a.send(MSG.empurrar, { alvo: b.sessionId, dir: [2, 0, 0] });
    await espera(200);
    expect(chats).toEqual([{ de: a.sessionId, nome: 'Ana', texto: 'bora tomar uma' }]);
    expect(empurroes).toEqual([{ de: a.sessionId, nome: 'Ana', dir: [1, 0, 0] }]);
    // longe demais: não empurra
    b.send(MSG.mov, mov([18.5, 0.15, -1]));
    await espera(120);
    a.send(MSG.empurrar, { alvo: b.sessionId, dir: [1, 0, 0] });
    await espera(150);
    expect(empurroes).toHaveLength(1);
    await Promise.all([a.leave(), b.leave()]);
  });

  it('posse de prop: o primeiro leva, o outro não consegue mexer', async () => {
    const a = await entrar('caju-4', 'Ana');
    const b = await entrar('caju-4', 'Beto');
    a.send(MSG.propPegar, { id: '3', pose: [1, 2, 3, 0, 0, 0, 1] });
    await espera(60);
    b.send(MSG.propPegar, { id: '3' });
    b.send(MSG.prop, { id: '3', pose: [9, 9, 9, 0, 0, 0, 1] });
    a.send(MSG.prop, { id: '3', pose: [1.5, 2, 3, 0, 0, 0, 1] });
    await espera(200);
    const p = b.state.props.get('3');
    expect(p.dono).toBe(a.sessionId);
    expect(p.x).toBeCloseTo(1.5);
    a.send(MSG.propSoltar, { id: '3', pose: [1.6, 2, 3, 0, 0, 0, 1] });
    await espera(150);
    expect(b.state.props.get('3').dono).toBe('');
    // quem sai solta o que tinha
    b.send(MSG.propPegar, { id: '4' });
    await espera(100);
    await b.leave();
    await espera(150);
    expect(a.state.props.get('4').dono).toBe('');
    await a.leave();
  });

  it('tim-tim quando dois brindam perto', async () => {
    const a = await entrar('caju-5', 'Ana');
    const b = await entrar('caju-5', 'Beto');
    const tins: { ids: string[] }[] = [];
    a.onMessage(MSG.timtim, (m) => tins.push(m));
    b.onMessage(MSG.timtim, () => {});
    a.onMessage(MSG.aviso, () => {});
    b.onMessage(MSG.aviso, () => {});
    a.send(MSG.mov, mov([17, 0.15, -5]));
    b.send(MSG.mov, mov([17.8, 0.15, -5]));
    await espera(150);
    a.send(MSG.brinde);
    await espera(100);
    b.send(MSG.brinde);
    await espera(200);
    expect(tins).toHaveLength(1);
    expect(new Set(tins[0].ids)).toEqual(new Set([a.sessionId, b.sessionId]));
    await Promise.all([a.leave(), b.leave()]);
  });

  it('compra no balcão, salva pelo token e recusa a mesma pessoa em duas abas', async () => {
    const token = 'teste-token-ana-0123456789';
    const a = await entrar('m3-1', 'Ana', token);
    const perfis: { carteira: number; bolsa: { itens: Record<string, number> } }[] = [];
    const resps: { ok: boolean; msg: string }[] = [];
    a.onMessage(MSG.perfil, (m) => perfis.push(m));
    a.onMessage(MSG.resp, (m) => resps.push(m));
    a.onMessage(MSG.aviso, () => {});
    // longe do balcão não vende
    a.send(MSG.mov, mov([0, 0.15, 0]));
    await espera(100);
    a.send(MSG.comprar, { loja: 'bar', item: 'cerveja' });
    await espera(150);
    expect(resps.at(-1)?.ok).toBe(false);
    // no balcão vende
    a.send(MSG.mov, mov([LOJAS.bar.balcao.x, 0.15, LOJAS.bar.balcao.z]));
    await espera(100);
    // (o servidor ignora o "teleporte": volta ao ponto e anda até lá aos poucos)
    sala(a).state.jogadores.get(a.sessionId)!.x = LOJAS.bar.balcao.x;
    sala(a).state.jogadores.get(a.sessionId)!.z = LOJAS.bar.balcao.z;
    a.send(MSG.comprar, { loja: 'bar', item: 'cerveja' });
    await espera(150);
    expect(perfis.at(-1)?.carteira).toBe(CARTEIRA_INICIAL - 900);
    expect(perfis.at(-1)?.bolsa.itens.cerveja).toBe(1);
    // outra aba com o mesmo token: recusada
    await expect(entrar('m3-1b', 'Ana2', token)).rejects.toThrow();
    await a.leave();
    await espera(100);
    const b = await entrar('m3-1', 'Ana', token);
    const p2: { carteira: number; bolsa: { itens: Record<string, number> } }[] = [];
    b.onMessage(MSG.perfil, (m) => p2.push(m));
    b.onMessage(MSG.aviso, () => {});
    await espera(150);
    expect(p2[0]?.carteira).toBe(CARTEIRA_INICIAL - 900);
    expect(p2[0]?.bolsa.itens.cerveja).toBe(1);
    await b.leave();
  });

  it('bebe, apaga, é carregado e acorda com água na cara', async () => {
    const a = await entrar('m3-2', 'Ana');
    const b = await entrar('m3-2', 'Beto');
    const efeitos: { tipo: string; id: string }[] = [];
    for (const r of [a, b]) {
      r.onMessage(MSG.aviso, () => {});
      r.onMessage(MSG.perfil, () => {});
      r.onMessage(MSG.resp, () => {});
    }
    b.onMessage(MSG.efeito, (m) => efeitos.push(m));
    a.onMessage(MSG.efeito, () => {});
    const room = sala(a);
    // Ana bebe uma cerveja de verdade (consumo pela mensagem)
    room.perfilDe(a.sessionId)!.bolsa.itens.cerveja = 1;
    a.send(MSG.usar, { item: 'cerveja' });
    await espera(150);
    expect(room.perfilDe(a.sessionId)!.bolsa.itens.casco).toBe(1);
    expect(room.perfilDe(a.sessionId)!.embriaguez.estomago).toBeGreaterThan(0);
    // ...e depois exagera (atalho do teste): no próximo segundo apaga
    room.perfilDe(a.sessionId)!.embriaguez.teor = 1.05;
    await espera(1300);
    const ja = room.state.jogadores.get(a.sessionId)!;
    expect(ja.apagado).toBe(true);
    expect(efeitos.some((e) => e.tipo === 'apagou' && e.id === a.sessionId)).toBe(true);
    // Beto, perto, carrega
    const jb = room.state.jogadores.get(b.sessionId)!;
    jb.x = ja.x + 1;
    jb.z = ja.z;
    b.send(MSG.carregar, { alvo: a.sessionId });
    await espera(150);
    expect(ja.carregadoPor).toBe(b.sessionId);
    expect(jb.carregando).toBe(a.sessionId);
    // e joga água: Ana acorda e sai das costas
    b.send(MSG.usar, { item: 'agua', alvo: a.sessionId });
    await espera(200);
    expect(ja.apagado).toBe(false);
    expect(ja.carregadoPor).toBe('');
    expect(jb.carregando).toBe('');
    expect(room.perfilDe(a.sessionId)!.embriaguez.ressaca).toBe(1);
    expect(efeitos.some((e) => e.tipo === 'agua')).toBe(true);
    await Promise.all([a.leave(), b.leave()]);
  });

  it('conta da mesa rachada e pix entre amigos', async () => {
    const a = await entrar('m3-3', 'Ana');
    const b = await entrar('m3-3', 'Beto');
    const avisos: string[] = [];
    const resps: { ok: boolean; msg: string }[] = [];
    for (const r of [a, b]) {
      r.onMessage(MSG.perfil, () => {});
      r.onMessage(MSG.efeito, () => {});
    }
    a.onMessage(MSG.aviso, (m) => avisos.push(m.texto));
    b.onMessage(MSG.aviso, () => {});
    a.onMessage(MSG.resp, () => {});
    b.onMessage(MSG.resp, (m) => resps.push(m));
    const room = sala(a);
    for (const r of [a, b]) {
      const j = room.state.jogadores.get(r.sessionId)!;
      j.x = LOJAS.bar.balcao.x;
      j.z = LOJAS.bar.balcao.z;
    }
    a.send(MSG.comprar, { loja: 'bar', item: 'cerveja', naConta: true });
    a.send(MSG.comprar, { loja: 'bar', item: 'espetinho', naConta: true });
    await espera(150);
    expect(room.state.conta).toBeGreaterThan(0);
    const total = room.state.conta;
    expect(room.perfilDe(a.sessionId)!.carteira).toBe(CARTEIRA_INICIAL);
    b.send(MSG.rachar);
    await espera(150);
    expect(room.state.conta).toBe(0);
    expect(room.perfilDe(a.sessionId)!.carteira + room.perfilDe(b.sessionId)!.carteira).toBe(2 * CARTEIRA_INICIAL - total);
    expect(avisos.some((t) => t.includes('rachada entre 2'))).toBe(true);
    // pix
    const antes = room.perfilDe(b.sessionId)!.carteira;
    a.send(MSG.pix, { nome: 'bet', centavos: 1250 });
    await espera(150);
    expect(room.perfilDe(b.sessionId)!.carteira).toBe(antes + 1250);
    expect(resps.some((r) => r.msg.includes('pix'))).toBe(true);
    // pix maior que o saldo: recusado
    a.send(MSG.pix, { nome: 'Beto', centavos: 99999999 });
    await espera(150);
    expect(room.perfilDe(b.sessionId)!.carteira).toBe(antes + 1250);
    await Promise.all([a.leave(), b.leave()]);
  });

  it('compra também na conveniência do posto e no Xê', async () => {
    const a = await entrar('caju-lojas', 'Ana', 'token-lojas-aaaaaaaa');
    await espera(100);
    const room = sala(a);
    const j = room.state.jogadores.get(a.sessionId)!;
    j.x = LOJAS.pelox.balcao.x;
    j.z = LOJAS.pelox.balcao.z;
    const aguas = room.perfilDe(a.sessionId)!.bolsa.itens.agua ?? 0;
    a.send(MSG.comprar, { loja: 'pelox', item: 'agua' });
    await espera(150);
    expect(room.perfilDe(a.sessionId)!.bolsa.itens.agua).toBe(aguas + 1);
    j.x = LOJAS.xe.balcao.x;
    j.z = LOJAS.xe.balcao.z;
    a.send(MSG.comprar, { loja: 'xe', item: LOJAS.xe.itens[0].id });
    await espera(150);
    expect(room.perfilDe(a.sessionId)!.carteira).toBeLessThan(CARTEIRA_INICIAL - 300);
    await a.leave();
  });

  it('sinuca: desafio com aposta, tacadas na vez certa e o pote vai para quem ganha', async () => {
    const a = await entrar('caju-sinuca', 'Ana', 'token-sinuca-aaaaaaaa');
    const b = await entrar('caju-sinuca', 'Beto', 'token-sinuca-bbbbbbbb');
    const tacadas: { mesa: string; quadros: number[][] }[] = [];
    b.onMessage(MSG.tacada, (m) => tacadas.push(m));
    b.onMessage(MSG.aviso, () => {});
    a.onMessage(MSG.aviso, () => {});
    await espera(100);
    const room = sala(a);
    const m = MESAS_SINUCA.bar;
    for (const r of [a, b]) {
      const j = room.state.jogadores.get(r.sessionId)!;
      j.x = m.x;
      j.z = m.z - 1.2;
    }
    a.send(MSG.sinuca, { acao: 'desafiar', mesa: 'bar', aposta: 2000 });
    await espera(120);
    expect(room.state.mesas.get('bar')!.estado).toBe('desafio');
    b.send(MSG.sinuca, { acao: 'aceitar', mesa: 'bar' });
    await espera(150);
    const mesa = room.state.mesas.get('bar')!;
    expect(mesa.estado).toBe('jogando');
    expect(room.perfilDe(a.sessionId)!.carteira).toBe(CARTEIRA_INICIAL - 2000);
    expect(room.perfilDe(b.sessionId)!.carteira).toBe(CARTEIRA_INICIAL - 2000);
    const p = JSON.parse(mesa.partida) as Partida;
    const vez = p.vez === 0 ? a : b;
    const fora = p.vez === 0 ? b : a;
    // fora da vez: ignorado
    fora.send(MSG.sinuca, { acao: 'tacada', mesa: 'bar', ang: 0, forca: 1 });
    await espera(120);
    expect(tacadas.length).toBe(0);
    vez.send(MSG.sinuca, { acao: 'tacada', mesa: 'bar', ang: 0.002, forca: 1 });
    await espera(150);
    expect(tacadas.length).toBe(1);
    expect(tacadas[0].quadros.length).toBeGreaterThan(5);
    expect(JSON.parse(mesa.partida).tacadas).toBe(1);
    // quem desiste perde: o pote vai para o outro
    mesa.ocupadaAte = 0;
    fora.send(MSG.sinuca, { acao: 'desistir', mesa: 'bar' });
    await espera(150);
    expect(room.perfilDe(vez.sessionId)!.carteira).toBe(CARTEIRA_INICIAL + 2000);
    expect(room.perfilDe(fora.sessionId)!.carteira).toBe(CARTEIRA_INICIAL - 2000);
    await Promise.all([a.leave(), b.leave()]);
  });

  it('TV troca de canal no bar e jukebox: pedir, votar e furar a fila', async () => {
    const a = await entrar('caju-juke', 'Ana', 'token-juke-aaaaaaaaaa');
    const b = await entrar('caju-juke', 'Beto', 'token-juke-bbbbbbbbbb');
    for (const r of [a, b]) r.onMessage(MSG.aviso, () => {});
    await espera(100);
    const room = sala(a);
    for (const r of [a, b]) {
      const j = room.state.jogadores.get(r.sessionId)!;
      j.x = JUKEBOX.x + 0.8;
      j.z = JUKEBOX.z;
    }
    a.send(MSG.tv, { canal: 'novela' });
    await espera(120);
    expect(room.state.tvCanal).toBe('novela');
    // relógio
    const hora = new Promise<{ c: number; s: number }>((ok) => a.onMessage(MSG.hora, ok));
    a.send(MSG.hora, { c: 123 });
    expect((await hora).c).toBe(123);

    a.send(MSG.juke, { acao: 'pedir', musica: MUSICAS[0].id });
    a.send(MSG.juke, { acao: 'pedir', musica: MUSICAS[1].id });
    b.send(MSG.juke, { acao: 'pedir', musica: MUSICAS[2].id });
    await espera(150);
    let j = JSON.parse(room.state.juke);
    // a primeira já começou a tocar (a rádio sai), duas na fila
    expect(j.tocando.musica).toBe(MUSICAS[0].id);
    expect(j.fila.map((p: { musica: string }) => p.musica)).toEqual([MUSICAS[1].id, MUSICAS[2].id]);
    expect(room.perfilDe(a.sessionId)!.carteira).toBe(CARTEIRA_INICIAL - 2 * JUKEBOX.precoPedir);
    // voto muda a ordem
    const nB = j.fila[1].n;
    a.send(MSG.juke, { acao: 'votar', n: nB });
    await espera(120);
    j = JSON.parse(room.state.juke);
    expect(j.fila[0].musica).toBe(MUSICAS[2].id);
    // furar põe na frente
    const nA = j.fila[1].n;
    a.send(MSG.juke, { acao: 'furar', n: nA });
    await espera(120);
    j = JSON.parse(room.state.juke);
    expect(j.fila[0].n).toBe(nA);
    expect(room.perfilDe(a.sessionId)!.carteira).toBe(CARTEIRA_INICIAL - 2 * JUKEBOX.precoPedir - JUKEBOX.precoFurar);
    await Promise.all([a.leave(), b.leave()]);
  });

  it('truco valendo B$: só a própria mão chega, fregueses completam a mesa e o pote vai para o time que ganha', async () => {
    const a = await entrar('caju-truco', 'Ana', 'token-truco-aaaaaaaaa');
    const b = await entrar('caju-truco', 'Beto', 'token-truco-bbbbbbbbb');
    const visoesA: { mesa: string; lugar: number; v: { maos: unknown[] } }[] = [];
    a.onMessage(MSG.mesaVisao, (m) => visoesA.push(m));
    b.onMessage(MSG.mesaVisao, () => {});
    for (const r of [a, b]) {
      r.onMessage(MSG.aviso, () => {});
      r.onMessage(MSG.resp, () => {});
      r.onMessage(MSG.perfil, () => {});
    }
    await espera(100);
    const room = sala(a);
    const def = MESAS_JOGO.find((m) => m.tipo === 'truco')!;
    for (const r of [a, b]) {
      const j = room.state.jogadores.get(r.sessionId)!;
      j.x = def.x;
      j.z = def.z + 1;
    }
    a.send(MSG.mesa, { acao: 'sentar', mesa: def.id, lugar: 0 });
    await espera(80);
    b.send(MSG.mesa, { acao: 'sentar', mesa: def.id, lugar: 1 });
    a.send(MSG.mesa, { acao: 'aposta', mesa: def.id, aposta: 1000 });
    await espera(100);
    b.send(MSG.mesa, { acao: 'comecar', mesa: def.id });
    await espera(150);
    const info = () => JSON.parse(room.state.jogos.get(def.id)!.info) as InfoMesaJogo;
    expect(info().estado).toBe('jogando');
    expect(info().lugares.filter((l) => l.bot)).toHaveLength(2);
    expect(info().pote).toBe(2000);
    expect(room.perfilDe(a.sessionId)!.carteira).toBe(CARTEIRA_INICIAL - 1000);
    expect(room.perfilDe(b.sessionId)!.carteira).toBe(CARTEIRA_INICIAL - 1000);
    // a visão da Ana tem as cartas dela e só a contagem das outras
    const v = visoesA.at(-1)!;
    expect(v.lugar).toBe(0);
    expect(Array.isArray(v.v.maos[0])).toBe(true);
    expect(typeof v.v.maos[1]).toBe('number');
    expect(room.state.jogos.get(def.id)!.pub).not.toContain('"maos":[[');
    // Beto levanta: um freguês assume e a aposta dele fica no pote
    b.send(MSG.mesa, { acao: 'levantar', mesa: def.id });
    await espera(100);
    expect(info().lugares[1].bot).toBe(true);
    // fecha a partida com o time da Ana ganhando
    const jogos = room.jogos as unknown as { encerrar(d: typeof def, v: number): void };
    jogos.encerrar(def, 0);
    await espera(100);
    expect(info().estado).toBe('fim');
    expect(room.perfilDe(a.sessionId)!.carteira).toBe(CARTEIRA_INICIAL + 1000);
    expect(room.perfilDe(b.sessionId)!.carteira).toBe(CARTEIRA_INICIAL - 1000);
    await Promise.all([a.leave(), b.leave()]);
  });

  it('dominó contra os fregueses: os bots jogam sozinhos e aposta sem adversário humano não vale', async () => {
    const a = await entrar('caju-domino', 'Ana', 'token-domino-aaaaaaaa');
    type V = { v: { vez: number | null; validas: unknown[] }; lugar: number };
    const visoes: V[] = [];
    a.onMessage(MSG.mesaVisao, (m: V) => visoes.push(m));
    a.onMessage(MSG.aviso, () => {});
    a.onMessage(MSG.resp, () => {});
    a.onMessage(MSG.perfil, () => {});
    await espera(100);
    const room = sala(a);
    const def = MESAS_JOGO.find((m) => m.tipo === 'domino')!;
    const j = room.state.jogadores.get(a.sessionId)!;
    j.x = def.x;
    j.z = def.z + 1;
    a.send(MSG.mesa, { acao: 'sentar', mesa: def.id });
    a.send(MSG.mesa, { acao: 'aposta', mesa: def.id, aposta: 2000 });
    a.send(MSG.mesa, { acao: 'comecar', mesa: def.id });
    await espera(150);
    expect(room.perfilDe(a.sessionId)!.carteira).toBe(CARTEIRA_INICIAL);
    const linha = () => (JSON.parse(room.state.jogos.get(def.id)!.pub) as { linha: unknown[] }).linha.length;
    for (let t = 0; t < 40 && linha() < 3; t++) {
      const vv = visoes.pop();
      visoes.length = 0;
      if (vv && vv.v.vez === vv.lugar && vv.v.validas.length) a.send(MSG.mesa, { acao: 'jogar', mesa: def.id, a: vv.v.validas[0] });
      await espera(250);
    }
    expect(linha()).toBeGreaterThanOrEqual(3);
    await a.leave();
    await espera(100);
    const info = JSON.parse(room.state.jogos.get(def.id)!.info) as InfoMesaJogo;
    expect(info.estado).toBe('livre');
  });

  it('M5: sala de 4 com empregos — um precisa do outro, e o XP fica salvo', async () => {
    const tokens = ['tok-garcom-0123456789', 'tok-guarda-0123456789', 'tok-ambula-0123456789', 'tok-client-0123456789'];
    const [g, q, v, c] = await Promise.all(['Gil', 'Quel', 'Vavá', 'Cida'].map((n, i) => entrar('emprego-1', n, tokens[i])));
    const rs = [g, q, v, c];
    const resps: Record<string, { ok: boolean; msg: string }[]> = {};
    const radio: string[] = [];
    let perfilG: { mini?: { tipo: string } | null; bandeja?: unknown; xp?: Record<string, number> } = {};
    for (const r of rs) {
      resps[r.sessionId] = [];
      r.onMessage(MSG.resp, (m) => resps[r.sessionId].push(m));
      r.onMessage(MSG.aviso, () => {});
      r.onMessage(MSG.perfil, () => {});
      r.onMessage(MSG.efeito, () => {});
      r.onMessage(MSG.trabPerfil, (m) => {
        if (r === g) perfilG = m;
      });
      r.onMessage(MSG.radio, (m) => radio.push(m.texto));
    }
    const room = sala(g);
    const por = (r: Room, x: number, z: number) => {
      const j = room.state.jogadores.get(r.sessionId)!;
      j.x = x;
      j.z = z;
    };
    const ultima = (r: Room) => resps[r.sessionId].at(-1);
    // NPCs chegam no cliente
    await espera(400);
    expect(c.state.npcs.size).toBeGreaterThanOrEqual(10);
    // cada um bate o ponto no seu lugar
    por(g, EMPREGOS.garcom.ponto.x, EMPREGOS.garcom.ponto.z);
    por(q, EMPREGOS.gcm.ponto.x, EMPREGOS.gcm.ponto.z);
    por(v, EMPREGOS.gcm.ponto.x, EMPREGOS.gcm.ponto.z);
    g.send(MSG.trabalho, { acao: 'ponto', emprego: 'garcom' });
    q.send(MSG.trabalho, { acao: 'ponto', emprego: 'gcm' });
    v.send(MSG.trabalho, { acao: 'licenca' });
    await espera(200);
    expect(room.perfilDe(v.sessionId)!.carteira).toBe(CARTEIRA_INICIAL - PRECO_LICENCA);
    por(v, EMPREGOS.ambulante.ponto.x, EMPREGOS.ambulante.ponto.z);
    v.send(MSG.trabalho, { acao: 'ponto', emprego: 'ambulante' });
    await espera(200);
    expect(c.state.jogadores.get(g.sessionId).emprego).toBe('garcom');
    expect(c.state.jogadores.get(q.sessionId).emprego).toBe('gcm');
    expect(c.state.jogadores.get(v.sessionId).emprego).toBe('ambulante');
    expect(c.state.jogadores.get(v.sessionId).licenca).toBe(true);
    // a guarda confere a licença do ambulante
    por(v, 20, 6);
    por(q, 20.8, 6);
    q.send(MSG.trabalho, { acao: 'fiscalizar', alvo: v.sessionId });
    await espera(150);
    expect(ultima(q)!.msg).toMatch(/em dia/);
    // a cliente compra milho do carrinho (o ambulante fica com 60%)
    por(c, 21, 6.4);
    const antesV = room.perfilDe(v.sessionId)!.carteira;
    c.send(MSG.trabalho, { acao: 'comprar', vendedor: v.sessionId, produto: 'milho' });
    await espera(150);
    expect(room.perfilDe(c.sessionId)!.bolsa.itens.milho).toBe(1);
    expect(room.perfilDe(v.sessionId)!.carteira).toBe(antesV + 300);
    // a cliente pede uma cerveja ao garçom, na mesa de fora
    por(c, 15.5, -9.6);
    c.send(MSG.trabalho, { acao: 'pedir', item: 'cerveja' });
    await espera(150);
    expect(radio.some((t) => t.includes('Cida'))).toBe(true);
    const tarefas = JSON.parse(c.state.tarefas) as { tipo: string; jogador: string }[];
    expect(tarefas.some((t) => t.tipo === 'servir' && t.jogador === c.sessionId)).toBe(true);
    // garçom: balcão → copo → mesa
    por(g, LOJAS.bar.balcao.x, LOJAS.bar.balcao.z);
    // pega primeiro o pedido mais antigo; repete até ser o da Cida
    for (let i = 0; i < 6; i++) {
      g.send(MSG.trabalho, { acao: 'pegar' });
      await espera(1000);
      g.send(MSG.trabalho, { acao: 'mini', qualidade: 1 });
      await espera(150);
      const tf = (JSON.parse(c.state.tarefas) as { pega: string; jogador: string }[]).find((t) => t.pega === g.sessionId);
      if (tf?.jogador === c.sessionId) break;
      // era de um freguês NPC: entrega lá
      const n = room.empregos.ex.npcs.find((x) => x.id === (room.empregos.ex.tarefas.find((t) => t.pega === g.sessionId)?.npcs[0] ?? -1));
      if (n) por(g, n.x + 0.8, n.z);
      g.send(MSG.trabalho, { acao: 'entregar' });
      await espera(150);
      por(g, LOJAS.bar.balcao.x, LOJAS.bar.balcao.z);
    }
    expect(perfilG.bandeja).toBeTruthy();
    expect(c.state.jogadores.get(g.sessionId).bandeja).toBe('cerveja');
    por(g, 16.3, -9.6);
    const antesG = room.perfilDe(g.sessionId)!.carteira;
    g.send(MSG.trabalho, { acao: 'entregar' });
    await espera(200);
    expect(room.perfilDe(c.sessionId)!.bolsa.itens.cerveja).toBe(1);
    expect(room.perfilDe(g.sessionId)!.carteira).toBeGreaterThan(antesG);
    const xp = perfilG.xp!.garcom;
    expect(xp).toBeGreaterThan(0);
    // o garçom vai pra casa e volta: XP salvo
    await g.leave();
    await espera(200);
    const g2 = await entrar('emprego-1', 'Gil', tokens[0]);
    await espera(200);
    expect(room.empregos.ex.trab.get(g2.sessionId)!.xp.garcom).toBe(xp);
    await Promise.all([g2.leave(), q.leave(), v.leave(), c.leave()]);
  });

  it('M5: aviãozinho anda à paisana e a guarda prende no flagra', async () => {
    const [a, q] = await Promise.all([entrar('emprego-2', 'Zé Pequenininho'), entrar('emprego-2', 'Quel')]);
    for (const r of [a, q]) for (const t of [MSG.resp, MSG.aviso, MSG.perfil, MSG.efeito, MSG.trabPerfil, MSG.radio]) r.onMessage(t, () => {});
    const room = sala(a);
    const por = (r: Room, x: number, z: number) => {
      const j = room.state.jogadores.get(r.sessionId)!;
      j.x = x;
      j.z = z;
    };
    por(q, EMPREGOS.gcm.ponto.x, EMPREGOS.gcm.ponto.z);
    por(a, EMPREGOS.aviaozinho.ponto.x, EMPREGOS.aviaozinho.ponto.z);
    q.send(MSG.trabalho, { acao: 'ponto', emprego: 'gcm' });
    a.send(MSG.trabalho, { acao: 'ponto', emprego: 'aviaozinho' });
    await espera(150);
    a.send(MSG.trabalho, { acao: 'encomenda' });
    await espera(200);
    // os outros não sabem que é aviãozinho
    expect(q.state.jogadores.get(a.sessionId).emprego).toBe('');
    expect(room.empregos.ex.trab.get(a.sessionId)!.carga).toBe(3);
    por(a, 0, 5);
    por(q, 0.8, 5);
    q.send(MSG.trabalho, { acao: 'abordar', alvo: a.sessionId });
    await espera(400);
    expect(q.state.jogadores.get(a.sessionId).detido).toBe(true);
    expect(room.perfilDe(a.sessionId)!.carteira).toBe(CARTEIRA_INICIAL - MULTA_AVIAOZINHO);
    const ja = room.state.jogadores.get(a.sessionId)!;
    expect(Math.hypot(ja.x - XADREZ.x, ja.z - XADREZ.z)).toBeLessThan(0.7);
    // tentar sair andando não adianta
    a.send(MSG.mov, mov([10, 0.15, 5]));
    await espera(300);
    expect(Math.hypot(room.state.jogadores.get(a.sessionId)!.x - XADREZ.x, 0)).toBeLessThan(0.7);
    await Promise.all([a.leave(), q.leave()]);
  });
});
