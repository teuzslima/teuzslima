import { Server } from '@colyseus/core';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { SALA } from '@boteco/shared';
import { BairroRoom } from './rooms/BairroRoom';
import { abrirRepo, type Repo } from './repo';

/** Sobe o servidor de salas. Cada `?sala=codigo` vira uma sala separada (até 8 pessoas). */
export async function iniciarServidor(porta: number = SALA.porta, silencioso = false, repo?: Repo): Promise<Server> {
  BairroRoom.repo = repo ?? (await abrirRepo());
  const dist = fileURLToPath(new URL('../../client/dist', import.meta.url));
  const server = new Server({
    transport: new WebSocketTransport(),
    greet: false,
    logger: silencioso ? { info() {}, warn() {}, error: console.error, debug() {} } : undefined,
    // Depois de `npm run build`, o próprio servidor entrega o jogo (uma porta só para jogar com a turma).
    express: (app) => {
      if (existsSync(dist)) app.use(express.static(dist));
    },
  });
  server.define(SALA.nome, BairroRoom).filterBy(['sala']);
  await server.listen(porta);
  if (!silencioso) console.log(`[boteco] servidor de salas na porta ${porta} · dados em ${BairroRoom.repo.tipo}${existsSync(dist) ? ` · jogo em http://localhost:${porta}` : ''}`);
  const fechar = () => {
    BairroRoom.repo.fechar();
    process.exit(0);
  };
  process.once('SIGINT', fechar);
  process.once('SIGTERM', fechar);
  return server;
}
