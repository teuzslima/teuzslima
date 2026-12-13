import { Client, type Room } from '@colyseus/sdk';
import { MSG, SALA, gerarSala, normalizarSala, type Aparencia, type Bolsa, type EventoSinuca, type ItemLoja, type LojaId, type MesaId, type MsgMov, type PoseProp, type Qualidade } from '@boteco/shared';

/** Mesa de sinuca como chega do servidor. */
export interface MesaRede {
  estado: string;
  a: string;
  b: string;
  nomeA: string;
  nomeB: string;
  aposta: number;
  partida: string;
  seq: number;
  ocupadaAte: number;
}

export interface TacadaRede {
  mesa: MesaId;
  seq: number;
  quadros: number[][];
  eventos: EventoSinuca[];
  lance: string;
  branca: [number, number] | null;
}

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
  mao: string;
  beber: number;
  teor: number;
  ressaca: number;
  apagado: boolean;
  carregadoPor: string;
  carregando: string;
  // M5
  emprego?: string;
  bandeja?: string;
  licenca?: boolean;
  detido?: boolean;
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
  // M3
  perfil(carteira: number, bolsa: Bolsa): void;
  resp(ok: boolean, msg: string): void;
  efeito(tipo: string, id: string, de?: string): void;
  extrato(linhas: { valor: number; motivo: string; em: number }[]): void;
  // M4
  tacada(t: TacadaRede): void;
  // jogos de mesa
  mesaVisao?(m: VisaoMesaRede): void;
  // M5
  trabPerfil?(m: TrabPerfilRede): void;
  radio?(emprego: string, texto: string): void;
}

/** Mesa de truco/dominó/damas como chega no estado (info e pub em JSON). */
export interface MesaJogoRede {
  tipo: string;
  info: string;
  pub: string;
  seq: number;
}

/** NPC do bairro como chega do servidor (M5). */
export interface NpcRede {
  nome: string;
  seed: number;
  tipo: string;
  x: number;
  z: number;
  yaw: number;
  estado: string;
  fala: string;
  quer: string;
  vendedor: string;
}

/** Perfil de trabalho (só para o dono). */
export interface TrabPerfilRede {
  emprego: string | null;
  xp: Record<string, number>;
  licencaAte: number;
  bandeja: { tarefa: number; item: string; qualidade: number } | null;
  mini: { tipo: 'copo' | 'acalmar'; seq: string[]; tarefa: number } | null;
  ganho: number;
  carga?: number;
  detidoAte?: number;
  passagens?: number;
  advertencias: number;
  bloqueadoAte: number;
  agora: number;
}

/** A visão de quem está sentado (com a própria mão), só para ele. */
export interface VisaoMesaRede {
  mesa: string;
  seq: number;
  lugar: number;
  v: unknown;
}

/** Identidade anônima deste navegador (a carteira fica salva no servidor com ela). */
export function tokenDoNavegador(): string {
  let t = localStorage.getItem('boteco.token');
  if (!t || !/^[A-Za-z0-9_-]{16,64}$/.test(t)) {
    t = crypto.randomUUID();
    localStorage.setItem('boteco.token', t);
  }
  return t;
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
  /** Entrou sem o token do navegador (já tinha outra aba aberta): nada é salvo. */
  visita = false;

  private constructor(private room: Room) {}

  static async conectar(sala: string, nome: string, aparencia: Aparencia, eventos: EventosRede, timeoutMs = 15000): Promise<Rede> {
    try {
      return await Rede.entrar(sala, nome, aparencia, eventos, timeoutMs, tokenDoNavegador());
    } catch (e) {
      // mesma pessoa em outra aba: entra como visita (carteira de visita, não salva)
      if (!/outra aba/i.test(String((e as Error)?.message ?? e))) throw e;
      const r = await Rede.entrar(sala, nome, aparencia, eventos, timeoutMs, undefined);
      r.visita = true;
      return r;
    }
  }

  private static async entrar(sala: string, nome: string, aparencia: Aparencia, eventos: EventosRede, timeoutMs: number, token: string | undefined): Promise<Rede> {
    const cliente = new Client(enderecoServidor());
    const entrada = cliente.joinOrCreate(SALA.nome, { sala, nome, aparencia, token });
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
    room.onMessage(MSG.perfil, (m: { carteira: number; bolsa: Bolsa }) => eventos.perfil(m.carteira, m.bolsa));
    room.onMessage(MSG.resp, (m: { ok: boolean; msg: string }) => eventos.resp(m.ok, m.msg));
    room.onMessage(MSG.efeito, (m: { tipo: string; id: string; de?: string }) => eventos.efeito(m.tipo, m.id, m.de));
    room.onMessage(MSG.extrato, (m: { linhas: { valor: number; motivo: string; em: number }[] }) => eventos.extrato(m.linhas));
    room.onMessage(MSG.tacada, (m: TacadaRede) => eventos.tacada(m));
    room.onMessage(MSG.mesaVisao, (m: VisaoMesaRede) => eventos.mesaVisao?.(m));
    room.onMessage(MSG.trabPerfil, (m: TrabPerfilRede) => eventos.trabPerfil?.(m));
    room.onMessage(MSG.radio, (m: { emprego: string; texto: string }) => eventos.radio?.(m.emprego, m.texto));
    room.onLeave(() => eventos.caiu());
    // o perfil enviado no onJoin pode chegar antes dos handlers acima: pede de novo
    room.send(MSG.perfil);
    const rede = new Rede(room);
    rede.acertarRelogio();
    return rede;
  }

  /** Diferença relógio do servidor − relógio daqui (ms). TV e jukebox usam para ficar todo mundo no mesmo trecho. */
  private desvio = 0;
  private melhorRtt = Infinity;

  private acertarRelogio(): void {
    this.room.onMessage(MSG.hora, (m: { c: number; s: number }) => {
      const agora = Date.now();
      const rtt = agora - m.c;
      if (!(rtt >= 0) || rtt > 5000) return;
      // a medida com menor ida-e-volta é a mais confiável
      if (rtt <= this.melhorRtt * 1.5) {
        this.melhorRtt = Math.min(this.melhorRtt, rtt);
        this.desvio = m.s + rtt / 2 - agora;
      }
    });
    const pedir = () => this.room.send(MSG.hora, { c: Date.now() });
    for (let i = 0; i < 4; i++) setTimeout(pedir, 300 * i);
    const id = setInterval(pedir, 30000);
    this.room.onLeave(() => clearInterval(id));
  }

  /** Agora, no relógio do servidor (ms). */
  agoraServidor(): number {
    return Date.now() + this.desvio;
  }

  get mesas(): MapaRede<MesaRede> {
    return this.room.state.mesas;
  }
  get tvCanal(): string {
    return this.room.state.tvCanal ?? 'esporte';
  }
  get juke(): string {
    return this.room.state.juke ?? '';
  }
  get npcs(): MapaRede<NpcRede> | undefined {
    return this.room.state.npcs;
  }
  get tarefas(): string {
    return this.room.state.tarefas ?? '[]';
  }
  trabalho(msg: Record<string, unknown>): void {
    this.room.send(MSG.trabalho, msg);
  }
  get jogos(): MapaRede<MesaJogoRede> | undefined {
    return this.room.state.jogos;
  }
  mesaJogo(msg: { acao: 'sentar' | 'levantar' | 'comecar' | 'aposta' | 'jogar'; mesa: string; lugar?: number; aposta?: number; a?: unknown }): void {
    this.room.send(MSG.mesa, msg);
  }
  sinuca(acao: 'desafiar' | 'aceitar' | 'desistir', mesa: MesaId, aposta = 0): void {
    this.room.send(MSG.sinuca, { acao, mesa, aposta });
  }
  tacada(mesa: MesaId, ang: number, forca: number, branca?: [number, number]): void {
    this.room.send(MSG.sinuca, { acao: 'tacada', mesa, ang, forca, branca });
  }
  tv(canal: string): void {
    this.room.send(MSG.tv, { canal });
  }
  jukebox(acao: 'pedir' | 'votar' | 'furar', arg: string | number): void {
    this.room.send(MSG.juke, acao === 'pedir' ? { acao, musica: arg } : { acao, n: arg });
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

  get conta(): number {
    return this.room.state.conta ?? 0;
  }

  comprar(loja: LojaId, item: ItemLoja, naConta: boolean): void {
    this.room.send(MSG.comprar, { loja, item, naConta });
  }
  usar(item: string, alvo?: string): void {
    this.room.send(MSG.usar, { item, alvo });
  }
  fumar(): void {
    this.room.send(MSG.fumar);
  }
  enrolarIni(): void {
    this.room.send(MSG.enrolarIni);
  }
  enrolarFim(q: Qualidade | null, devolver = false): void {
    this.room.send(MSG.enrolarFim, { q, devolver });
  }
  cascos(): void {
    this.room.send(MSG.cascos);
  }
  rachar(): void {
    this.room.send(MSG.rachar);
  }
  pix(nome: string, centavos: number): void {
    this.room.send(MSG.pix, { nome, centavos });
  }
  carregar(alvo: string): void {
    this.room.send(MSG.carregar, { alvo });
  }
  pedirExtrato(): void {
    this.room.send(MSG.extrato);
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
