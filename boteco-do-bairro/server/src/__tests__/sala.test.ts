import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import type { Server } from '@colyseus/core';
import { MSG, SALA, TAM_RAGDOLL } from '@boteco/shared';
import { iniciarServidor } from '../servidor';

const PORTA = 2601;
let server: Server;
const url = `ws://localhost:${PORTA}`;
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const entrar = (sala: string, nome: string): Promise<Room> => new Client(url).joinOrCreate(SALA.nome, { sala, nome });
const mov = (p: [number, number, number], extra: object = {}) => ({ p, yaw: 0, andar: 0, correr: 0, noAr: false, emote: 'nenhum', fumando: '', fumar: 0, tosse: 0, ...extra });

beforeAll(async () => {
  server = await iniciarServidor(PORTA, true);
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
});
