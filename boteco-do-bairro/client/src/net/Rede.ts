import { Client, type Room } from '@colyseus/sdk';
import { MSG, SALA, gerarSala, normalizarSala, type Aparencia, type MsgMov, type PoseProp } from '@boteco/shared';

/** Visão do estado de um jogador como chega do servidor (decodificado por reflexão). */
export interface JogadorRede {
  nome: string;
  aparencia: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  andar: number;
  correr: number;
  noAr: boolean;
  emote: string;
  fumando: string;
  fumar: number;
  tosse: number;
  enrolar: number;
  seda: number;
  caido: boolean;
  rag: ArrayLike<number>;
  seq: number;
}

export interface PropRede {
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  dono: string;
  quebrado: boolean;
  seq: number;
}

interface MapaRede<T> {
  forEach(cb: (v: T, k: string) => void): void;
  get(k: string): T | undefined;
  size: number;
}

export interface EventosRede {
  chat(de: string, nome: string, texto: string): void;
  empurrao(de: string, nome: string, dir: [number, number, number]): void;
  timtim(ids: string[], p: [number, number, number]): void;
  aviso(texto: string): void;
  caiu(): void;
}

/** Endereço do servidor: VITE_SERVIDOR, ou a mesma máquina na porta 2567 (no build servido pelo próprio servidor, a mesma origem). */
export function enderecoServidor(): string {
  const env = import.meta.env.VITE_SERVIDOR as string | undefined;
  if (env) return env;
  const ws = location.protocol === 'https:' ? 'wss' : 'ws';
  if (!import.meta.env.DEV && location.port === String(SALA.porta)) return `${ws}://${location.host}`;
  return `${ws}://${location.hostname}:${SALA.porta}`;
}

/** Sala da URL (`?sala=...`); se não tiver, inventa uma e põe na URL para compartilhar. */
export function salaDaUrl(): string {
  const u = new URL(location.href);
  const s = normalizarSala(u.searchParams.get('sala'));
  if (s) return s;
  const nova = gerarSala();
  u.searchParams.set('sala', nova);
  history.replaceState(null, '', u.toString());
  return nova;
}

/** Conexão com a sala do bairro. */
export class Rede {
  private constructor(private room: Room) {}

  static async conectar(sala: string, nome: string, aparencia: Aparencia, eventos: EventosRede, timeoutMs = 15000): Promise<Rede> {
    const cliente = new Client(enderecoServidor());
    const entrada = cliente.joinOrCreate(SALA.nome, { sala, nome, aparencia });
    let desistiu = false;
    // Se a entrada chegar depois do tempo esgotado, sai na hora: não deixa um "fantasma" na sala.
    entrada.then((r) => { if (desistiu) void r.leave(); }, () => {});
    let timer: ReturnType<typeof setTimeout> | undefined;
    const room = await Promise.race([
      entrada,
      new Promise<never>((_, rej) => { timer = setTimeout(() => { desistiu = true; rej(new Error('tempo esgotado')); }, timeoutMs); }),
    ]).finally(() => clearTimeout(timer));
    room.onMessage(MSG.chat, (m: { de: string; nome: string; texto: string }) => eventos.chat(m.de, m.nome, m.texto));
    room.onMessage(MSG.empurrao, (m: { de: string; nome: string; dir: [number, number, number] }) => eventos.empurrao(m.de, m.nome, m.dir));
    room.onMessage(MSG.timtim, (m: { ids: string[]; p: [number, number, number] }) => eventos.timtim(m.ids, m.p));
    room.onMessage(MSG.aviso, (m: { texto: string }) => eventos.aviso(m.texto));
    room.onLeave(() => eventos.caiu());
    return new Rede(room);
  }

  get meuId(): string {
    return this.room.sessionId;
  }

  get pronto(): boolean {
    return !!this.room.state?.jogadores;
  }

  get jogadores(): MapaRede<JogadorRede> {
    return this.room.state.jogadores;
  }

  get props(): MapaRede<PropRede> {
    return this.room.state.props;
  }

  get relogio(): number {
    return this.room.state.relogio;
  }

  get sala(): string {
    return this.room.state.sala;
  }

  mover(m: MsgMov): void {
    this.room.send(MSG.mov, m);
  }

  chat(texto: string): void {
    this.room.send(MSG.chat, texto);
  }

  empurrar(alvo: string, dir: [number, number, number]): void {
    this.room.send(MSG.empurrar, { alvo, dir });
  }

  brindar(): void {
    this.room.send(MSG.brinde);
  }

  pegarProp(id: string, pose: PoseProp): void {
    this.room.send(MSG.propPegar, { id, pose });
  }

  poseProp(id: string, pose: PoseProp): void {
    this.room.send(MSG.prop, { id, pose });
  }

  soltarProp(id: string, pose: PoseProp): void {
    this.room.send(MSG.propSoltar, { id, pose });
  }

  quebrarProp(id: string): void {
    this.room.send(MSG.propQuebrar, { id });
  }

  sair(): void {
    void this.room.leave();
  }
}
