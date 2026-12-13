import {
  APOSTAS,
  IDS_MESAS,
  JUKEBOX,
  MESAS_SINUCA,
  MSG,
  brancaValida,
  formatarDinheiro,
  julgar,
  mesaPerto,
  musica,
  noBar,
  novaPartida,
  ordenarFila,
  podeFurar,
  podePedir,
  pote,
  simular,
  validarCanal,
  validarTacada,
  votar,
  canal as canalDe,
  type MesaId,
  type Partida,
  type Pedido,
} from '@boteco/shared';
import { MesaSinuca, type EstadoBairro } from './estado';
import type { RegJogador } from '../repo';

/** O que o BairroRoom empresta para a sinuca, a TV e a jukebox. */
export interface Ctx {
  state: EstadoBairro;
  reg(id: string): RegJogador | undefined;
  responder(id: string, ok: boolean, msg: string): void;
  /** Mudou a carteira: salva e manda o perfil. */
  carteiraMudou(id: string): void;
  transacao(de: string | null, para: string | null, valor: number, motivo: string): void;
  broadcast(tipo: string, msg: unknown): void;
  aviso(texto: string): void;
  depois(ms: number, fn: () => void): void;
  agora(): number;
}

interface Juke {
  tocando: { musica: string; inicio: number; nome: string } | null;
  fila: Pedido[];
}

/** Uma jogada sem tacada por este tempo passa a vez. */
const TEMPO_VEZ = 120_000;
/** Desafio sem ninguém aceitar some depois de... */
const TEMPO_DESAFIO = 120_000;

/**
 * Sinuca, TV e jukebox do bairro (M4). Tudo aqui é autoridade do servidor:
 * a física da sinuca roda aqui e a trajetória vai pronta para os clientes animarem.
 */
export class Diversao {
  private desde = new Map<MesaId, number>();
  private ultimoCanal = 0;
  private juke: Juke = { tocando: null, fila: [] };
  private nPedido = 1;
  private nFuro = 1;

  constructor(private c: Ctx) {
    for (const id of IDS_MESAS) c.state.mesas.set(id, new MesaSinuca());
  }

  // ───────────────────────────── sinuca ─────────────────────────────

  aoSinuca(id: string, bruto: unknown): void {
    const j = this.c.state.jogadores.get(id);
    const m = bruto as { acao?: unknown; mesa?: unknown; aposta?: unknown };
    if (!j || typeof m?.mesa !== 'string' || !IDS_MESAS.includes(m.mesa as MesaId)) return;
    const mesaId = m.mesa as MesaId;
    const mesa = this.c.state.mesas.get(mesaId)!;
    if (m.acao === 'desistir') return this.desistir(mesaId, id, true);
    if (j.apagado) return;
    if (m.acao === 'tacada') return this.tacada(mesaId, mesa, id, bruto);
    if (mesaPerto(j.x, j.z) !== mesaId) return this.c.responder(id, false, 'Chegue perto da mesa.');
    if (this.mesaDe(id) && this.mesaDe(id) !== mesaId) return this.c.responder(id, false, 'Você já está numa partida na outra mesa.');
    const reg = this.c.reg(id);
    if (!reg) return;
    if (m.acao === 'desafiar') {
      if (mesa.estado !== 'livre') return this.c.responder(id, false, 'A mesa tá ocupada.');
      const aposta = typeof m.aposta === 'number' && (APOSTAS as readonly number[]).includes(m.aposta) ? m.aposta : 0;
      if (reg.carteira < aposta) return this.c.responder(id, false, `Não tem ${formatarDinheiro(aposta)} para apostar.`);
      mesa.estado = 'desafio';
      mesa.a = id;
      mesa.nomeA = j.nome;
      mesa.b = '';
      mesa.nomeB = '';
      mesa.aposta = aposta;
      mesa.partida = '';
      this.desde.set(mesaId, this.c.agora());
      this.c.aviso(`🎱 ${j.nome} chamou alguém para a sinuca${aposta ? ` valendo ${formatarDinheiro(aposta)}` : ''}. Chegue na mesa e aperte G!`);
      return this.c.responder(id, true, 'Desafio lançado. Esperando alguém aceitar…');
    }
    if (m.acao === 'aceitar') {
      if (mesa.estado !== 'desafio') return this.c.responder(id, false, 'Ninguém desafiou ainda.');
      if (mesa.a === id) return this.c.responder(id, false, 'Jogar contra você mesmo não vale!');
      const regA = this.c.reg(mesa.a);
      if (!regA) return this.limpar(mesaId);
      if (reg.carteira < mesa.aposta) return this.c.responder(id, false, `A aposta é ${formatarDinheiro(mesa.aposta)} e você não tem.`);
      if (regA.carteira < mesa.aposta) {
        this.c.responder(mesa.a, false, 'Você gastou o dinheiro da aposta! Desafio cancelado.');
        this.limpar(mesaId);
        return this.c.responder(id, false, 'Quem desafiou ficou sem o dinheiro da aposta.');
      }
      if (mesa.aposta > 0) {
        for (const [quem, r] of [[mesa.a, regA], [id, reg]] as const) {
          r.carteira -= mesa.aposta;
          this.c.transacao(r.id, null, mesa.aposta, `${mesaNome(mesaId)}: aposta`);
          this.c.carteiraMudou(quem);
        }
      }
      mesa.b = id;
      mesa.nomeB = j.nome;
      mesa.estado = 'jogando';
      const seed = Math.floor(Math.random() * 1e9);
      mesa.partida = JSON.stringify(novaPartida(seed, Math.random() < 0.5 ? 0 : 1));
      mesa.seq++;
      mesa.ocupadaAte = 0;
      this.desde.set(mesaId, this.c.agora());
      const p = JSON.parse(mesa.partida) as Partida;
      this.c.aviso(`🎱 ${mesa.nomeA} × ${mesa.nomeB} na sinuca${mesa.aposta ? ` (pote ${formatarDinheiro(pote(mesa.aposta))})` : ''}. Abre ${p.vez === 0 ? mesa.nomeA : mesa.nomeB}.`);
    }
  }

  private tacada(mesaId: MesaId, mesa: MesaSinuca, id: string, bruto: unknown): void {
    if (mesa.estado !== 'jogando' || !mesa.partida) return;
    const agora = this.c.agora();
    if (agora < mesa.ocupadaAte) return;
    const p = JSON.parse(mesa.partida) as Partida;
    if (p.vencedor !== null) return;
    const vez = p.vez === 0 ? mesa.a : mesa.b;
    if (vez !== id) return this.c.responder(id, false, 'Não é sua vez.');
    const t = validarTacada(bruto);
    if (!t) return;
    const bolas = p.bolas.map((b) => (b ? ([b[0], b[1]] as [number, number]) : null));
    if (t.branca && p.bolaNaMao) {
      if (!brancaValida(bolas, t.branca[0], t.branca[1])) return this.c.responder(id, false, 'Não dá pra pôr a branca aí.');
      bolas[0] = t.branca;
    }
    const r = simular(bolas, t.ang, t.forca);
    const nova = julgar({ ...p, bolas }, r, [mesa.nomeA, mesa.nomeB]);
    mesa.partida = JSON.stringify(nova);
    mesa.seq++;
    mesa.ocupadaAte = agora + r.duracao * 1000 + 400;
    this.desde.set(mesaId, agora);
    this.c.broadcast(MSG.tacada, { mesa: mesaId, seq: mesa.seq, quadros: r.quadros, eventos: r.eventos, lance: nova.lance, branca: t.branca && p.bolaNaMao ? t.branca : null });
    if (nova.vencedor !== null) {
      const seq = mesa.seq;
      this.c.depois(r.duracao * 1000 + 600, () => {
        if (mesa.seq === seq) this.encerrar(mesaId, nova.vencedor === 0 ? mesa.a : mesa.b, nova.lance);
      });
    }
  }

  /** Paga o pote e libera a mesa. */
  private encerrar(mesaId: MesaId, vencedor: string, frase: string): void {
    const mesa = this.c.state.mesas.get(mesaId)!;
    if (mesa.estado !== 'jogando') return;
    const nome = vencedor === mesa.a ? mesa.nomeA : mesa.nomeB;
    const premio = pote(mesa.aposta);
    const reg = this.c.reg(vencedor);
    if (premio > 0 && reg) {
      reg.carteira += premio;
      this.c.transacao(null, reg.id, premio, `${mesaNome(mesaId)}: prêmio`);
      this.c.carteiraMudou(vencedor);
    }
    this.c.aviso(`🎱 ${frase}${premio > 0 ? ` ${nome} leva ${formatarDinheiro(premio)}.` : ''}`);
    // deixa a mesa como terminou por uns segundos e arruma
    mesa.estado = 'fim';
    this.c.depois(5000, () => {
      if (mesa.estado === 'fim') this.limpar(mesaId);
    });
  }

  private limpar(mesaId: MesaId): void {
    const mesa = this.c.state.mesas.get(mesaId)!;
    mesa.estado = 'livre';
    mesa.a = mesa.b = mesa.nomeA = mesa.nomeB = '';
    mesa.aposta = 0;
    mesa.partida = '';
    mesa.seq++;
    mesa.ocupadaAte = 0;
  }

  /** Em que mesa está jogando/desafiando. */
  mesaDe(id: string): MesaId | null {
    for (const m of IDS_MESAS) {
      const s = this.c.state.mesas.get(m)!;
      if ((s.estado === 'desafio' || s.estado === 'jogando') && (s.a === id || s.b === id)) return m;
    }
    return null;
  }

  private desistir(mesaId: MesaId, id: string, avisar: boolean): void {
    const mesa = this.c.state.mesas.get(mesaId)!;
    if (mesa.estado === 'desafio' && mesa.a === id) {
      this.limpar(mesaId);
      if (avisar) this.c.responder(id, true, 'Desafio cancelado.');
      return;
    }
    if (mesa.estado !== 'jogando' || (mesa.a !== id && mesa.b !== id)) return;
    const quem = id === mesa.a ? mesa.nomeA : mesa.nomeB;
    const outro = id === mesa.a ? mesa.b : mesa.a;
    const nomeOutro = id === mesa.a ? mesa.nomeB : mesa.nomeA;
    this.encerrar(mesaId, outro, `${quem} ${avisar ? 'pediu pra sair' : 'foi embora'}. Vitória de ${nomeOutro}!`);
  }

  /** Quem saiu da sala perde a partida (e o desafio some). */
  saiu(id: string): void {
    const m = this.mesaDe(id);
    if (m) this.desistir(m, id, false);
    if (this.juke.fila.some((p) => p.por === id || p.votos.includes(id))) {
      for (const p of this.juke.fila) p.votos = p.votos.filter((v) => v !== id);
      this.publicarJuke();
    }
  }

  // ───────────────────────────── TV ─────────────────────────────

  aoTv(id: string, bruto: unknown): void {
    const j = this.c.state.jogadores.get(id);
    const novo = validarCanal((bruto as { canal?: unknown })?.canal);
    if (!j || !novo || j.apagado) return;
    if (!noBar(j.x, j.z)) return this.c.responder(id, false, 'O controle da TV fica no bar.');
    const agora = this.c.agora();
    if (agora - this.ultimoCanal < 1500) return;
    this.ultimoCanal = agora;
    this.c.state.tvCanal = novo;
    this.c.responder(id, true, `📺 ${canalDe(novo)?.nome}`);
  }

  // ───────────────────────────── jukebox ─────────────────────────────

  aoJuke(id: string, bruto: unknown): void {
    const j = this.c.state.jogadores.get(id);
    const reg = this.c.reg(id);
    const m = bruto as { acao?: unknown; musica?: unknown; n?: unknown };
    if (!j || !reg || j.apagado) return;
    const perto = Math.hypot(j.x - JUKEBOX.x, j.z - JUKEBOX.z) <= JUKEBOX.alcance + 0.5;
    if (m?.acao === 'votar') {
      if (!noBar(j.x, j.z)) return this.c.responder(id, false, 'Vote de dentro do bar.');
      const r = votar(this.juke.fila, m.n, id);
      if (r.ok) this.publicarJuke();
      return this.c.responder(id, r.ok, r.msg);
    }
    if (!perto) return this.c.responder(id, false, 'Chegue perto da jukebox.');
    if (m?.acao === 'pedir') {
      const r = podePedir(this.juke.fila, m.musica, id, reg.carteira);
      if (!r.ok) return this.c.responder(id, false, r.msg);
      reg.carteira -= JUKEBOX.precoPedir;
      this.c.transacao(reg.id, null, JUKEBOX.precoPedir, 'jukebox: pedido');
      this.c.carteiraMudou(id);
      const n = this.nPedido++;
      this.juke.fila.push({ n, musica: m.musica as string, por: id, nome: j.nome, votos: [], furou: 0, ordem: n });
      // a rádio do bar sai na hora para a primeira música pedida
      if (!this.juke.tocando) this.proxima();
      this.publicarJuke();
      return this.c.responder(id, true, r.msg);
    }
    if (m?.acao === 'furar') {
      const r = podeFurar(this.juke.fila, m.n, reg.carteira);
      if (!r.ok) return this.c.responder(id, false, r.msg);
      reg.carteira -= JUKEBOX.precoFurar;
      this.c.transacao(reg.id, null, JUKEBOX.precoFurar, 'jukebox: furou a fila');
      this.c.carteiraMudou(id);
      this.juke.fila.find((p) => p.n === m.n)!.furou = this.nFuro++;
      this.publicarJuke();
      this.c.aviso(`🎵 ${j.nome} pagou pra furar a fila da jukebox!`);
      return this.c.responder(id, true, r.msg);
    }
  }

  private proxima(): void {
    const [prox] = ordenarFila(this.juke.fila);
    if (!prox) {
      this.juke.tocando = null;
      return;
    }
    this.juke.fila = this.juke.fila.filter((p) => p !== prox);
    this.juke.tocando = { musica: prox.musica, inicio: this.c.agora() + 1500, nome: prox.nome };
  }

  private publicarJuke(): void {
    this.c.state.juke = JSON.stringify({ tocando: this.juke.tocando, fila: ordenarFila(this.juke.fila) });
  }

  /** Chamado a cada segundo: troca de música, desafios e vezes esquecidas. */
  tique(): void {
    const agora = this.c.agora();
    const t = this.juke.tocando;
    if (t) {
      const m = musica(t.musica);
      if (!m || agora > t.inicio + m.dur * 1000 + 1500) {
        this.proxima();
        this.publicarJuke();
      }
    }
    for (const id of IDS_MESAS) {
      const mesa = this.c.state.mesas.get(id)!;
      const desde = this.desde.get(id) ?? agora;
      if (mesa.estado === 'desafio' && agora - desde > TEMPO_DESAFIO) {
        this.c.responder(mesa.a, false, 'Ninguém aceitou a sinuca. Desafio cancelado.');
        this.limpar(id);
      }
      if (mesa.estado === 'jogando' && agora - desde > TEMPO_VEZ && agora > mesa.ocupadaAte) {
        const p = JSON.parse(mesa.partida) as Partida;
        if (p.vencedor !== null) continue;
        const nome = p.vez === 0 ? mesa.nomeA : mesa.nomeB;
        p.vez = p.vez === 0 ? 1 : 0;
        p.bolaNaMao = true;
        p.lance = `${nome} demorou demais. Bola na mão para ${p.vez === 0 ? mesa.nomeA : mesa.nomeB}.`;
        mesa.partida = JSON.stringify(p);
        mesa.seq++;
        this.desde.set(id, agora);
      }
    }
  }

  /** Para os testes. */
  get fila(): Pedido[] {
    return this.juke.fila;
  }
}

const mesaNome = (id: MesaId): string => MESAS_SINUCA[id].nome;
