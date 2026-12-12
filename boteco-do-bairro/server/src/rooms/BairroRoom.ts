import { Room, type Client } from '@colyseus/core';
import {
  MSG,
  PROPS,
  SALA,
  SPAWN_PADRAO,
  TAM_RAGDOLL,
  aparenciaAleatoria,
  empurraoValido,
  movimentoPlausivel,
  normalizarSala,
  parceirosDeBrinde,
  sanitizarChat,
  sanitizarNome,
  validarAparencia,
  validarMov,
  validarPoseProp,
} from '@boteco/shared';
import { EstadoBairro, Jogador, PropEstado } from './estado';

/** Minutos de jogo por segundo real (mesmo ritmo do M1). */
const RELOGIO_VELOCIDADE = 0.5;

interface Extra {
  ultimoMov: number;
  ultimoBrinde: number;
  ultimoChat: number;
}

/**
 * Uma sala = um bairro com até 8 jogadores.
 * O cliente manda no próprio corpo; aqui só validamos, arbitramos posse de props e repassamos eventos.
 */
export class BairroRoom extends Room<{ state: EstadoBairro }> {
  maxClients = SALA.maxJogadores;
  state = new EstadoBairro();
  maxMessagesPerSecond = 80;
  private extra = new Map<string, Extra>();
  /** Última vez que o dono mandou a pose de cada prop. */
  private posseVista = new Map<string, number>();

  onCreate(opcoes: { sala?: string }): void {
    this.state.sala = normalizarSala(opcoes?.sala) ?? 'praca';
    this.clock.setInterval(() => {
      this.state.relogio = (this.state.relogio + RELOGIO_VELOCIDADE) % 1440;
    }, 1000);

    this.onMessage(MSG.mov, (c, m) => this.aoMover(c, m));
    this.onMessage(MSG.chat, (c, m) => this.aoChat(c, m));
    this.onMessage(MSG.empurrar, (c, m) => this.aoEmpurrar(c, m));
    this.onMessage(MSG.propPegar, (c, m) => this.aoPegarProp(c, m));
    this.onMessage(MSG.prop, (c, m) => this.aoPoseProp(c, m));
    this.onMessage(MSG.propSoltar, (c, m) => this.aoSoltarProp(c, m));
    this.onMessage(MSG.propQuebrar, (c, m) => this.aoQuebrarProp(c, m));
    this.onMessage(MSG.brinde, (c) => this.aoBrindar(c));
  }

  onJoin(client: Client, opcoes: { nome?: string; aparencia?: unknown }): void {
    const j = new Jogador();
    j.nome = sanitizarNome(opcoes?.nome);
    j.aparencia = JSON.stringify(validarAparencia(opcoes?.aparencia) ?? aparenciaAleatoria());
    // nasce espalhado em volta do spawn para ninguém nascer dentro do outro
    const n = this.state.jogadores.size;
    const ang = n * 2.4;
    j.x = SPAWN_PADRAO.x + Math.cos(ang) * 0.9 * Math.min(n, 1);
    j.y = SPAWN_PADRAO.y;
    j.z = SPAWN_PADRAO.z + Math.sin(ang) * 0.9 * Math.min(n, 1);
    j.yaw = Math.PI;
    this.state.jogadores.set(client.sessionId, j);
    this.extra.set(client.sessionId, { ultimoMov: Date.now(), ultimoBrinde: -1e9, ultimoChat: 0 });
    this.broadcast(MSG.aviso, { texto: `${j.nome} chegou no bairro` }, { except: client });
  }

  onLeave(client: Client): void {
    const j = this.state.jogadores.get(client.sessionId);
    this.state.jogadores.delete(client.sessionId);
    this.extra.delete(client.sessionId);
    // solta os props que ele estava simulando
    this.state.props.forEach((p) => {
      if (p.dono === client.sessionId) p.dono = '';
    });
    if (j) this.broadcast(MSG.aviso, { texto: `${j.nome} foi pra casa` });
  }

  private aoMover(c: Client, bruto: unknown): void {
    const j = this.state.jogadores.get(c.sessionId);
    const ex = this.extra.get(c.sessionId);
    const m = validarMov(bruto);
    if (!j || !ex || !m) return;
    const agora = Date.now();
    // teleporte suspeito: ignora a posição (o resto do estado ainda vale)
    const ok = movimentoPlausivel([j.x, j.y, j.z], m.p, agora - ex.ultimoMov) || j.seq === 0;
    ex.ultimoMov = agora;
    if (ok) {
      j.x = m.p[0];
      j.y = m.p[1];
      j.z = m.p[2];
    }
    j.yaw = m.yaw;
    j.andar = m.andar;
    j.correr = m.correr;
    j.noAr = m.noAr;
    j.emote = m.emote;
    j.fumando = m.fumando;
    j.fumar = m.fumar;
    j.tosse = m.tosse;
    j.enrolar = m.enrolar ?? 0;
    j.seda = m.seda ?? 0;
    j.caido = m.rag !== undefined;
    if (m.rag) {
      if (j.rag.length !== TAM_RAGDOLL) {
        j.rag.clear();
        j.rag.push(...m.rag);
      } else for (let i = 0; i < TAM_RAGDOLL; i++) if (j.rag[i] !== m.rag[i]) j.rag[i] = m.rag[i];
    } else if (j.rag.length > 0) j.rag.clear();
    j.seq++;
  }

  private aoChat(c: Client, bruto: unknown): void {
    const j = this.state.jogadores.get(c.sessionId);
    const ex = this.extra.get(c.sessionId);
    const texto = sanitizarChat(bruto);
    if (!j || !ex || !texto) return;
    const agora = Date.now();
    if (agora - ex.ultimoChat < 400) return; // anti-flood
    ex.ultimoChat = agora;
    this.broadcast(MSG.chat, { de: c.sessionId, nome: j.nome, texto });
  }

  private aoEmpurrar(c: Client, bruto: unknown): void {
    const m = bruto as { alvo?: unknown; dir?: unknown };
    const eu = this.state.jogadores.get(c.sessionId);
    if (!eu || typeof m?.alvo !== 'string' || m.alvo === c.sessionId) return;
    const alvo = this.state.jogadores.get(m.alvo);
    const d = m.dir;
    if (!alvo || !Array.isArray(d) || d.length !== 3 || !d.every((v) => typeof v === 'number' && Number.isFinite(v))) return;
    if (!empurraoValido([eu.x, eu.y, eu.z], [alvo.x, alvo.y, alvo.z])) return;
    const n = Math.hypot(d[0], d[2]) || 1;
    const cliente = this.clients.find((x) => x.sessionId === m.alvo);
    cliente?.send(MSG.empurrao, { de: c.sessionId, nome: eu.nome, dir: [d[0] / n, 0, d[2] / n] });
  }

  private propValido(id: unknown): id is string {
    if (typeof id !== 'string' || !/^\d{1,4}$/.test(id)) return false;
    const n = Number(id);
    return n >= 0 && n < PROPS.length;
  }

  private aoPegarProp(c: Client, bruto: unknown): void {
    const id = (bruto as { id?: unknown })?.id;
    if (!this.propValido(id)) return;
    let p = this.state.props.get(id);
    if (p?.quebrado) return;
    const agora = Date.now();
    if (p && p.dono && p.dono !== c.sessionId && agora - (this.posseVista.get(id) ?? 0) < SALA.posseExpira) return;
    if (!p) {
      p = new PropEstado();
      const pose = validarPoseProp((bruto as { pose?: unknown }).pose);
      if (pose) [p.x, p.y, p.z, p.qx, p.qy, p.qz, p.qw] = pose;
      this.state.props.set(id, p);
    }
    p.dono = c.sessionId;
    this.posseVista.set(id, agora);
  }

  private aoPoseProp(c: Client, bruto: unknown): void {
    const m = bruto as { id?: unknown; pose?: unknown };
    if (!this.propValido(m?.id)) return;
    const p = this.state.props.get(m.id);
    const pose = validarPoseProp(m.pose);
    if (!p || p.dono !== c.sessionId || !pose) return;
    [p.x, p.y, p.z, p.qx, p.qy, p.qz, p.qw] = pose;
    p.seq++;
    this.posseVista.set(m.id, Date.now());
  }

  private aoSoltarProp(c: Client, bruto: unknown): void {
    const m = bruto as { id?: unknown; pose?: unknown };
    if (!this.propValido(m?.id)) return;
    const p = this.state.props.get(m.id);
    if (!p || p.dono !== c.sessionId) return;
    const pose = validarPoseProp(m.pose);
    if (pose) [p.x, p.y, p.z, p.qx, p.qy, p.qz, p.qw] = pose;
    p.dono = '';
    p.seq++;
  }

  private aoQuebrarProp(c: Client, bruto: unknown): void {
    const id = (bruto as { id?: unknown })?.id;
    if (!this.propValido(id) || PROPS[Number(id)].tipo !== 'garrafa') return;
    const p = this.state.props.get(id);
    // só quebra quem está simulando (ou se ninguém está)
    if (p && p.dono && p.dono !== c.sessionId) return;
    const q = p ?? new PropEstado();
    q.quebrado = true;
    q.dono = '';
    if (!p) this.state.props.set(id, q);
  }

  private aoBrindar(c: Client): void {
    const eu = this.state.jogadores.get(c.sessionId);
    const ex = this.extra.get(c.sessionId);
    if (!eu || !ex) return;
    const agora = Date.now();
    if (agora - ex.ultimoBrinde < 600) return;
    ex.ultimoBrinde = agora;
    const outros: { id: string; p: [number, number, number]; t: number }[] = [];
    this.state.jogadores.forEach((j, id) => {
      const e = this.extra.get(id);
      if (e) outros.push({ id, p: [j.x, j.y, j.z], t: e.ultimoBrinde });
    });
    const parceiros = parceirosDeBrinde({ id: c.sessionId, p: [eu.x, eu.y, eu.z], t: agora }, outros);
    if (parceiros.length === 0) return;
    for (const id of parceiros) {
      const e = this.extra.get(id);
      if (e) e.ultimoBrinde = -1e9; // cada brinde vale um tim-tim só
    }
    ex.ultimoBrinde = -1e9;
    this.broadcast(MSG.timtim, { ids: [c.sessionId, ...parceiros], p: [eu.x, eu.y + 1.2, eu.z] });
  }
}
