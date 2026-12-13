import { Room, type Client } from '@colyseus/core';
import {
  LOJAS,
  MESADA,
  MSG,
  PROPS,
  avancar,
  comecarEnrolar,
  comprar,
  consumir,
  devolverCascos,
  ehConsumivel,
  formatarDinheiro,
  fumarDaBolsa,
  enrolarLingua,
  guardarEnrolado,
  horaDoJogo,
  ingerir,
  levarAgua,
  lojaPerto,
  noBar,
  rachar,
  validarPix,
  type ItemLoja,
  type LojaId,
  type Qualidade,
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
import { Diversao } from './Diversao';
import { MesasJogo, type CtxJogo } from './MesasJogo';
import { Empregos } from './Empregos';
import { tokenValido, type RegJogador, type Repo } from '../repo';

/** Quem está jogando agora (em qualquer sala deste servidor): um perfil, uma aba. */
const ativos = new Set<string>();

/** Minutos de jogo por segundo real (mesmo ritmo do M1). */
const RELOGIO_VELOCIDADE = 0.5;

interface Extra {
  ultimoMov: number;
  /** Posição nova "fora do lugar" (respawn, teleporte) e desde quando ela se mantém coerente. */
  salto: { p: [number, number, number]; desde: number; ultimo: number } | null;
  ultimoBrinde: number;
  ultimoChat: number;
  /** Perfil salvo (carteira, bolsa, embriaguez). */
  reg: RegJogador;
  ultimoUso: number;
  enrolando: boolean;
  ultimoSalvo: number;
}

/**
 * Uma sala = um bairro com até 8 jogadores.
 * O cliente manda no próprio corpo; aqui só validamos, arbitramos posse de props e repassamos eventos.
 */
export class BairroRoom extends Room<{ state: EstadoBairro }> {
  maxClients = SALA.maxJogadores;
  state = new EstadoBairro();
  maxMessagesPerSecond = 80;
  /** Banco: o servidor põe aqui antes de abrir salas. */
  static repo: Repo;
  private extra = new Map<string, Extra>();
  /** Última vez que o dono mandou a pose de cada prop. */
  private posseVista = new Map<string, number>();
  /** M4: sinuca, TV e jukebox. */
  diversao!: Diversao;
  jogos!: MesasJogo;
  empregos!: Empregos;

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
    // M3
    this.onMessage(MSG.comprar, (c, m) => this.aoComprar(c, m));
    this.onMessage(MSG.usar, (c, m) => this.aoUsar(c, m));
    this.onMessage(MSG.fumar, (c) => this.aoFumar(c));
    this.onMessage(MSG.enrolarIni, (c) => this.aoEnrolarIni(c));
    this.onMessage(MSG.enrolarFim, (c, m) => this.aoEnrolarFim(c, m));
    this.onMessage(MSG.cascos, (c) => this.aoCascos(c));
    this.onMessage(MSG.rachar, (c) => this.aoRachar(c));
    this.onMessage(MSG.pix, (c, m) => this.aoPix(c, m));
    this.onMessage(MSG.carregar, (c, m) => this.aoCarregar(c, m));
    this.onMessage(MSG.extrato, (c) => this.aoExtrato(c));
    this.onMessage(MSG.perfil, (c) => this.enviarPerfil(c));
    this.clock.setInterval(() => this.passarTempo(1), 1000);
    // M4
    const ctx: CtxJogo = {
      state: this.state,
      reg: (id) => this.extra.get(id)?.reg,
      responder: (id, ok, msg) => {
        const cl = this.clients.find((x) => x.sessionId === id);
        if (cl) this.responder(cl, ok, msg);
      },
      carteiraMudou: (id) => {
        const ex = this.extra.get(id);
        if (ex) this.salvar(ex);
        const cl = this.clients.find((x) => x.sessionId === id);
        if (cl) this.enviarPerfil(cl);
      },
      transacao: (de, para, valor, motivo) => BairroRoom.repo.transacao(de, para, valor, motivo),
      broadcast: (tipo, msg) => this.broadcast(tipo, msg),
      aviso: (texto) => this.broadcast(MSG.aviso, { texto }),
      depois: (ms, fn) => void this.clock.setTimeout(fn, ms),
      agora: () => Date.now(),
      enviar: (id, tipo, msg) => this.clients.find((x) => x.sessionId === id)?.send(tipo, msg),
    };
    this.diversao = new Diversao(ctx);
    this.jogos = new MesasJogo(ctx);
    this.onMessage(MSG.mesa, (c, m) => this.jogos.aoMesa(c.sessionId, m));
    this.clock.setInterval(() => this.jogos.tique(), 250);
    this.onMessage(MSG.sinuca, (c, m) => this.diversao.aoSinuca(c.sessionId, m));
    this.onMessage(MSG.tv, (c, m) => this.diversao.aoTv(c.sessionId, m));
    this.onMessage(MSG.juke, (c, m) => this.diversao.aoJuke(c.sessionId, m));
    this.onMessage(MSG.hora, (c, m) => c.send(MSG.hora, { c: (m as { c?: unknown })?.c, s: Date.now() }));
    this.clock.setInterval(() => this.diversao.tique(), 1000);
    // M5: empregos e NPCs
    this.empregos = new Empregos(ctx, {
      acordar: (id) => {
        const j = this.state.jogadores.get(id);
        const ex = this.extra.get(id);
        if (!j || !ex) return;
        this.aoAcordar(id, j);
        this.espelharEmbriaguez(j, ex.reg);
        this.salvar(ex);
      },
      salvarEmpregos: (id) => {
        const ex = this.extra.get(id);
        const s = this.empregos?.ex.salvavel(id);
        if (!ex || !s) return;
        ex.reg.empregos = s;
        if (Date.now() - ex.ultimoSalvo > 3000) this.salvar(ex);
      },
    });
    this.onMessage(MSG.trabalho, (c, m) => this.empregos.aoTrabalho(c.sessionId, m));
    this.clock.setInterval(() => this.empregos.tique(), 250);
  }

  /** Recusa a mesma pessoa em duas abas (a carteira é uma só). */
  onAuth(_c: Client, opcoes: { token?: unknown }): boolean {
    if (tokenValido(opcoes?.token) && this.regAtivo(opcoes.token)) throw new Error('Você já está no bairro em outra aba.');
    return true;
  }

  private regAtivo(token: string): boolean {
    const r = BairroRoom.repo.porToken(token);
    return r !== null && ativos.has(r.id);
  }

  onJoin(client: Client, opcoes: { nome?: string; aparencia?: unknown; token?: unknown }): void {
    const j = new Jogador();
    j.nome = sanitizarNome(opcoes?.nome);
    j.aparencia = JSON.stringify(validarAparencia(opcoes?.aparencia) ?? aparenciaAleatoria());
    // perfil salvo pelo token anônimo (sem token válido: perfil de visita, que não volta)
    const repo = BairroRoom.repo;
    const token = tokenValido(opcoes?.token) ? opcoes.token : `visita-${client.sessionId}-${Date.now()}`;
    let reg = repo.porToken(token);
    let mesada = false;
    if (!reg) reg = repo.criar(token, j.nome, j.aparencia);
    else if (new Date(reg.ultimoLogin).toDateString() !== new Date().toDateString()) {
      reg.carteira += MESADA;
      repo.transacao(null, reg.id, MESADA, 'mesada do dia');
      mesada = true;
    }
    reg.nome = j.nome;
    reg.aparencia = j.aparencia;
    reg.ultimoLogin = Date.now();
    repo.salvar(reg);
    ativos.add(reg.id);
    this.espelharEmbriaguez(j, reg);
    // nasce espalhado em volta do spawn para ninguém nascer dentro do outro
    const n = this.state.jogadores.size;
    const ang = n * 2.4;
    j.x = SPAWN_PADRAO.x + Math.cos(ang) * 0.9 * Math.min(n, 1);
    j.y = SPAWN_PADRAO.y;
    j.z = SPAWN_PADRAO.z + Math.sin(ang) * 0.9 * Math.min(n, 1);
    j.yaw = Math.PI;
    this.state.jogadores.set(client.sessionId, j);
    this.extra.set(client.sessionId, { ultimoMov: Date.now(), salto: null, ultimoBrinde: -1e9, ultimoChat: 0, reg, ultimoUso: 0, enrolando: false, ultimoSalvo: Date.now() });
    this.broadcast(MSG.aviso, { texto: `${j.nome} chegou no bairro` }, { except: client });
    this.enviarPerfil(client);
    this.empregos.entrou(client.sessionId);
    if (mesada) this.responder(client, true, `Caiu a mesada do dia: ${formatarDinheiro(MESADA)}.`);
  }

  onLeave(client: Client): void {
    const j = this.state.jogadores.get(client.sessionId);
    const ex = this.extra.get(client.sessionId);
    if (ex) {
      const emp = this.empregos.ex.salvavel(client.sessionId);
      if (emp) ex.reg.empregos = emp;
      BairroRoom.repo.salvar(ex.reg);
      ativos.delete(ex.reg.id);
    }
    if (j) this.soltarCarga(client.sessionId, j);
    this.diversao.saiu(client.sessionId);
    this.jogos.saiu(client.sessionId);
    this.empregos.saiu(client.sessionId);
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
    let ok = movimentoPlausivel([j.x, j.y, j.z], m.p, agora - ex.ultimoMov) || j.seq === 0;
    if (ok) ex.salto = null;
    else {
      // respawn/teleporte legítimo do cliente: se a posição nova continua coerente por meio segundo, aceita
      const sa = ex.salto;
      if (sa && movimentoPlausivel(sa.p, m.p, agora - sa.ultimo)) {
        sa.p = m.p;
        sa.ultimo = agora;
        if (agora - sa.desde >= 500) {
          ok = true;
          ex.salto = null;
        }
      } else ex.salto = { p: m.p, desde: agora, ultimo: agora };
    }
    ex.ultimoMov = agora;
    // no xadrez a posição é a da gaiola (o servidor segura)
    if (j.detido) ok = false;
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
    // só mostra na mão o que tem na bolsa
    j.mao = m.mao && (ex.reg.bolsa.itens[m.mao] ?? 0) > 0 ? m.mao : '';
    j.beber = j.mao ? (m.beber ?? 0) : 0;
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
    // quem bebeu fala enrolado (o servidor decide, pela embriaguez que ele mesmo conta)
    this.broadcast(MSG.chat, { de: c.sessionId, nome: j.nome, texto: enrolarLingua(texto, ex.reg.embriaguez.teor) });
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

  // ───────────────────────────── M3: economia ─────────────────────────────

  private enviarPerfil(c: Client): void {
    const ex = this.extra.get(c.sessionId);
    if (ex) c.send(MSG.perfil, { carteira: ex.reg.carteira, bolsa: ex.reg.bolsa });
  }

  private responder(c: Client, ok: boolean, msg: string): void {
    if (msg) c.send(MSG.resp, { ok, msg });
  }

  private salvar(ex: Extra): void {
    BairroRoom.repo.salvar(ex.reg);
    ex.ultimoSalvo = Date.now();
  }

  private sessao(c: Client): { j: Jogador; ex: Extra } | null {
    const j = this.state.jogadores.get(c.sessionId);
    const ex = this.extra.get(c.sessionId);
    return j && ex ? { j, ex } : null;
  }

  private aoComprar(c: Client, bruto: unknown): void {
    const s = this.sessao(c);
    const m = bruto as { loja?: unknown; item?: unknown; naConta?: unknown };
    if (!s || s.j.apagado || typeof m?.loja !== 'string' || !Object.hasOwn(LOJAS, m.loja) || typeof m.item !== 'string') return;
    const loja = m.loja as LojaId;
    // precisa estar no balcão daquela loja
    if (lojaPerto(s.j.x, s.j.z) !== loja) return this.responder(c, false, 'Chegue mais perto do balcão.');
    const naConta = m.naConta === true && LOJAS[loja].conta;
    const r = comprar(s.ex.reg, loja, m.item as ItemLoja, { diaDeJogo: horaDoJogo(this.state.relogio), naConta, contaAtual: this.state.conta });
    if (r.ok) {
      if (naConta) this.state.conta += r.preco;
      else BairroRoom.repo.transacao(s.ex.reg.id, null, r.preco, `${LOJAS[loja].nome}: ${m.item}`);
      this.salvar(s.ex);
      this.enviarPerfil(c);
    }
    this.responder(c, r.ok, r.msg);
  }

  private aoUsar(c: Client, bruto: unknown): void {
    const s = this.sessao(c);
    const m = bruto as { item?: unknown; alvo?: unknown };
    if (!s || s.j.apagado || s.j.carregadoPor || !ehConsumivel(m?.item)) return;
    const agora = Date.now();
    if (agora - s.ex.ultimoUso < 900) return; // um gole de cada vez
    // água com alvo: joga na cara de alguém
    if (m.item === 'agua' && typeof m.alvo === 'string' && m.alvo !== c.sessionId) {
      const alvo = this.state.jogadores.get(m.alvo);
      const exAlvo = this.extra.get(m.alvo);
      if (!alvo || !exAlvo || Math.hypot(alvo.x - s.j.x, alvo.z - s.j.z) > SALA.alcanceAjuda) return this.responder(c, false, 'Longe demais.');
      if (!consumir(s.ex.reg, 'agua').ok) return this.responder(c, false, 'Cadê a água?');
      s.ex.ultimoUso = agora;
      const acordou = levarAgua(exAlvo.reg.embriaguez);
      if (acordou) this.aoAcordar(m.alvo, alvo);
      this.espelharEmbriaguez(alvo, exAlvo.reg);
      this.broadcast(MSG.efeito, { tipo: 'agua', id: m.alvo, de: c.sessionId });
      this.salvar(s.ex);
      this.enviarPerfil(c);
      return this.responder(c, true, acordou ? `Acordou ${alvo.nome} na base do balde!` : `Refrescou ${alvo.nome}.`);
    }
    const r = consumir(s.ex.reg, m.item);
    if (!r.ok) return this.responder(c, false, r.msg);
    s.ex.ultimoUso = agora;
    ingerir(s.ex.reg.embriaguez, m.item);
    this.espelharEmbriaguez(s.j, s.ex.reg);
    this.salvar(s.ex);
    this.enviarPerfil(c);
  }

  private aoFumar(c: Client): void {
    const s = this.sessao(c);
    if (!s || s.j.apagado) return;
    if (fumarDaBolsa(s.ex.reg)) {
      this.salvar(s.ex);
      this.enviarPerfil(c);
    }
  }

  private aoEnrolarIni(c: Client): void {
    const s = this.sessao(c);
    if (!s || s.j.apagado || s.ex.enrolando) return;
    if (comecarEnrolar(s.ex.reg)) {
      s.ex.enrolando = true;
      this.salvar(s.ex);
      this.enviarPerfil(c);
    }
  }

  private aoEnrolarFim(c: Client, bruto: unknown): void {
    const s = this.sessao(c);
    if (!s || !s.ex.enrolando) return;
    s.ex.enrolando = false;
    const m = bruto as { q?: unknown; devolver?: unknown };
    if (m?.q === 'perfeito' || m?.q === 'ok' || m?.q === 'torto') guardarEnrolado(s.ex.reg, m.q as Qualidade);
    else if (m?.devolver === true) {
      // desistiu antes de mexer no tabaco: o material volta
      s.ex.reg.bolsa.tabaco++;
      s.ex.reg.bolsa.sedas++;
    }
    this.salvar(s.ex);
    this.enviarPerfil(c);
  }

  private aoCascos(c: Client): void {
    const s = this.sessao(c);
    if (!s || !lojaPerto(s.j.x, s.j.z)) return;
    const r = devolverCascos(s.ex.reg);
    if (r.ok) {
      BairroRoom.repo.transacao(null, s.ex.reg.id, r.valor, 'cascos devolvidos');
      this.salvar(s.ex);
      this.enviarPerfil(c);
    }
    this.responder(c, r.ok, r.ok ? `${r.msg} +${formatarDinheiro(r.valor)}` : r.msg);
  }

  private aoRachar(c: Client): void {
    const s = this.sessao(c);
    if (!s) return;
    if (this.state.conta <= 0) return this.responder(c, false, 'A conta tá zerada.');
    if (!noBar(s.j.x, s.j.z)) return this.responder(c, false, 'A conta se racha no bar.');
    const ids: string[] = [];
    this.state.jogadores.forEach((j, id) => {
      if (noBar(j.x, j.z) && this.extra.has(id)) ids.push(id);
    });
    const total = this.state.conta;
    const r = rachar(total, ids.map((id) => this.extra.get(id)!.reg.carteira));
    ids.forEach((id, k) => {
      const ex = this.extra.get(id)!;
      if (r.pagos[k] <= 0) return;
      ex.reg.carteira -= r.pagos[k];
      BairroRoom.repo.transacao(ex.reg.id, null, r.pagos[k], 'Bar do Sêo Zé: conta da mesa');
      this.salvar(ex);
      const cl = this.clients.find((x) => x.sessionId === id);
      if (cl) this.enviarPerfil(cl);
    });
    this.state.conta = r.resto;
    const parte = formatarDinheiro(Math.ceil(total / ids.length));
    const resto = r.resto > 0 ? ` Ficou pendurado ${formatarDinheiro(r.resto)}.` : '';
    this.broadcast(MSG.aviso, { texto: `Conta de ${formatarDinheiro(total)} rachada entre ${ids.length}: ${parte} cada.${resto}` });
    this.responder(c, true, `Conta rachada: ${parte} cada.`);
  }

  private aoPix(c: Client, bruto: unknown): void {
    const s = this.sessao(c);
    const m = bruto as { nome?: unknown; centavos?: unknown };
    if (!s || typeof m?.nome !== 'string') return;
    const nome = m.nome.trim().toLowerCase();
    const candidatos: string[] = [];
    this.state.jogadores.forEach((j, id) => {
      if (id !== c.sessionId && j.nome.toLowerCase() === nome) candidatos.push(id);
    });
    if (candidatos.length === 0)
      this.state.jogadores.forEach((j, id) => {
        if (id !== c.sessionId && j.nome.toLowerCase().startsWith(nome)) candidatos.push(id);
      });
    if (candidatos.length !== 1) return this.responder(c, false, candidatos.length ? 'Tem mais de um com esse nome. Escreva o nome inteiro.' : 'Ninguém com esse nome na sala.');
    const v = validarPix(m.centavos, s.ex.reg.carteira);
    if (!v.ok) return this.responder(c, false, v.msg);
    const valor = m.centavos as number;
    const destId = candidatos[0];
    const dest = this.extra.get(destId)!;
    s.ex.reg.carteira -= valor;
    dest.reg.carteira += valor;
    BairroRoom.repo.transacao(s.ex.reg.id, dest.reg.id, valor, 'pix');
    this.salvar(s.ex);
    this.salvar(dest);
    this.enviarPerfil(c);
    const cl = this.clients.find((x) => x.sessionId === destId);
    const nomeDest = this.state.jogadores.get(destId)!.nome;
    this.responder(c, true, `Pix de ${formatarDinheiro(valor)} para ${nomeDest}.`);
    if (cl) {
      this.enviarPerfil(cl);
      this.responder(cl, true, `${s.j.nome} te mandou um pix de ${formatarDinheiro(valor)}.`);
    }
  }

  private aoExtrato(c: Client): void {
    const s = this.sessao(c);
    if (!s) return;
    const id = s.ex.reg.id;
    const linhas = BairroRoom.repo.extrato(id, 15).map((t) => ({ valor: t.para === id ? t.valor : -t.valor, motivo: t.motivo, em: t.criadoEm }));
    c.send(MSG.extrato, { linhas });
  }

  // ───────────────────────────── M3: embriaguez ─────────────────────────────

  private espelharEmbriaguez(j: Jogador, reg: RegJogador): void {
    const e = reg.embriaguez;
    j.teor = Math.round(e.teor * 1000) / 1000;
    j.ressaca = Math.round(e.ressaca * 100) / 100;
    j.apagado = e.apagado > 0;
  }

  private passarTempo(dt: number): void {
    const agora = Date.now();
    this.state.jogadores.forEach((j, id) => {
      const ex = this.extra.get(id);
      if (!ex) return;
      for (const ev of avancar(ex.reg.embriaguez, dt)) {
        if (ev === 'vomitou') this.broadcast(MSG.efeito, { tipo: 'vomito', id });
        if (ev === 'apagou') {
          this.soltarCarga(id, j);
          this.broadcast(MSG.efeito, { tipo: 'apagou', id });
        }
        if (ev === 'acordou') this.aoAcordar(id, j);
      }
      this.espelharEmbriaguez(j, ex.reg);
      if (agora - ex.ultimoSalvo > 15000) this.salvar(ex);
    });
  }

  private aoAcordar(id: string, j: Jogador): void {
    if (j.carregadoPor) {
      const quem = this.state.jogadores.get(j.carregadoPor);
      if (quem) quem.carregando = '';
      j.carregadoPor = '';
    }
    this.broadcast(MSG.efeito, { tipo: 'acordou', id });
  }

  /** Larga quem está carregando e sai das costas de quem carrega. */
  private soltarCarga(id: string, j: Jogador): void {
    if (j.carregando) {
      const alvo = this.state.jogadores.get(j.carregando);
      if (alvo) alvo.carregadoPor = '';
      j.carregando = '';
    }
    if (j.carregadoPor) {
      const quem = this.state.jogadores.get(j.carregadoPor);
      if (quem) quem.carregando = '';
      j.carregadoPor = '';
    }
    void id;
  }

  /** { alvo: id } pega um amigo apagado nas costas; { alvo: '' } larga. */
  private aoCarregar(c: Client, bruto: unknown): void {
    const s = this.sessao(c);
    const alvoId = (bruto as { alvo?: unknown })?.alvo;
    if (!s || typeof alvoId !== 'string') return;
    if (alvoId === '' || s.j.carregando) {
      if (s.j.carregando) {
        const alvo = this.state.jogadores.get(s.j.carregando);
        if (alvo) alvo.carregadoPor = '';
        s.j.carregando = '';
      }
      return;
    }
    const alvo = this.state.jogadores.get(alvoId);
    if (!alvo || alvoId === c.sessionId || s.j.apagado || s.j.carregadoPor) return;
    if (!alvo.apagado) return this.responder(c, false, 'Só dá pra carregar quem apagou.');
    if (alvo.carregadoPor) return this.responder(c, false, 'Alguém já tá carregando.');
    if (Math.hypot(alvo.x - s.j.x, alvo.z - s.j.z) > SALA.alcanceAjuda) return this.responder(c, false, 'Chegue mais perto.');
    alvo.carregadoPor = c.sessionId;
    s.j.carregando = alvoId;
    this.responder(c, true, `Carregando ${alvo.nome} nas costas. G para largar.`);
  }

  /** Para os testes: quanto o jogador tem. */
  perfilDe(sessionId: string): RegJogador | undefined {
    return this.extra.get(sessionId)?.reg;
  }
}
