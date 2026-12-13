import {
  APOSTAS_JOGO,
  MESAS_JOGO,
  MOTORES,
  MSG,
  NOMES_BOTS,
  PAUSA_BOT,
  TEMPO_VEZ_JOGO,
  apostaValeEntre,
  dividirPote,
  formatarDinheiro,
  infoVazia,
  mesaJogoPerto,
  mulberry32,
  type InfoMesaJogo,
  type MesaJogoDef,
  type Motor,
} from '@boteco/shared';
import { MesaJogoEstado } from './estado';
import type { Ctx } from './Diversao';

export interface CtxJogo extends Ctx {
  /** Manda uma mensagem só para um jogador. */
  enviar(id: string, tipo: string, msg: unknown): void;
}

interface Rodando {
  motor: Motor;
  e: unknown;
  r: () => number;
  /** Quem apostou (sessionIds) — só eles recebem ou perdem. */
  apostaram: string[];
  proxBot: number;
  vezDesde: number;
  vezDe: number | null;
  /** Quando acabou (a mesa fica mostrando o resultado uns segundos). */
  fimEm: number;
}

const ACOES = new Set(['sentar', 'levantar', 'comecar', 'aposta', 'jogar']);

/**
 * Truco, dominó e damas (autoridade do servidor). As mãos ficam aqui: cada humano sentado
 * recebe só a sua visão (MSG.mesaVisao); o estado público vai em JSON para todo mundo.
 * Lugar vazio na hora de começar vira freguês da casa (bot).
 */
export class MesasJogo {
  private rodando = new Map<string, Rodando>();
  private infos = new Map<string, InfoMesaJogo>();
  private nBot = 0;

  constructor(private c: CtxJogo) {
    for (const def of MESAS_JOGO) {
      const m = new MesaJogoEstado();
      m.tipo = def.tipo;
      this.infos.set(def.id, infoVazia(def));
      c.state.jogos.set(def.id, m);
      this.publicar(def);
    }
  }

  info(id: string): InfoMesaJogo | undefined {
    return this.infos.get(id);
  }

  aoMesa(id: string, bruto: unknown): void {
    const j = this.c.state.jogadores.get(id);
    const m = bruto as { acao?: unknown; mesa?: unknown; lugar?: unknown; aposta?: unknown; a?: unknown };
    if (!j || typeof m?.acao !== 'string' || !ACOES.has(m.acao)) return;
    const def = MESAS_JOGO.find((x) => x.id === m.mesa);
    if (!def) return;
    const info = this.infos.get(def.id)!;
    const meuLugar = info.lugares.findIndex((l) => l.id === id);
    if (m.acao === 'levantar') return this.levantar(def, id);
    if (m.acao === 'jogar') {
      if (meuLugar < 0) return;
      return this.jogar(def, meuLugar, m.a, false);
    }
    if (m.acao === 'sentar') {
      if (j.apagado) return;
      if (mesaJogoPerto(j.x, j.z)?.id !== def.id) return this.c.responder(id, false, 'Chegue perto da mesa.');
      if (meuLugar >= 0) return;
      const outra = this.mesaDe(id);
      if (outra) this.levantar(MESAS_JOGO.find((x) => x.id === outra)!, id);
      let k = typeof m.lugar === 'number' && Number.isInteger(m.lugar) ? m.lugar : -1;
      const livre = (i: number) => i >= 0 && i < info.lugares.length && !info.lugares[i].id && (info.estado !== 'jogando' || (info.lugares[i].bot && info.aposta === 0));
      if (!livre(k)) k = info.lugares.findIndex((_, i) => livre(i));
      if (k < 0) return this.c.responder(id, false, info.estado === 'jogando' ? 'Mesa cheia (ou valendo dinheiro). Espere a próxima.' : 'Mesa cheia.');
      info.lugares[k] = { id, nome: j.nome, bot: false };
      if (!info.dono) info.dono = id;
      this.publicar(def);
      if (info.estado === 'jogando') {
        this.c.aviso(`🃏 ${j.nome} assumiu o lugar de um freguês no ${MOTORES[def.tipo].nome.toLowerCase()}.`);
        this.enviarVisoes(def);
      }
      return this.c.responder(id, true, `Sentou na ${def.nome.toLowerCase()}.`);
    }
    if (meuLugar < 0) return;
    if (m.acao === 'aposta') {
      if (info.estado === 'jogando' || info.dono !== id) return;
      const v = typeof m.aposta === 'number' && (APOSTAS_JOGO as readonly number[]).includes(m.aposta) ? m.aposta : 0;
      info.aposta = v;
      this.publicar(def);
      return;
    }
    if (m.acao === 'comecar') {
      if (info.estado === 'jogando') return;
      return this.comecar(def, id);
    }
  }

  private mesaDe(id: string): string | null {
    for (const [mid, info] of this.infos) if (info.lugares.some((l) => l.id === id)) return mid;
    return null;
  }

  private nomeBot(info: InfoMesaJogo): string {
    for (let i = 0; i < NOMES_BOTS.length; i++) {
      const n = NOMES_BOTS[(this.nBot + i) % NOMES_BOTS.length];
      if (!info.lugares.some((l) => l.nome === n)) {
        this.nBot++;
        return n;
      }
    }
    return 'Freguês';
  }

  private comecar(def: MesaJogoDef, id: string): void {
    const info = this.infos.get(def.id)!;
    const motor = MOTORES[def.tipo];
    // completa com os fregueses da casa
    info.lugares = info.lugares.map((l) => (l.id ? l : { id: '', nome: this.nomeBot(info), bot: true }));
    const humanos = info.lugares.filter((l) => l.id);
    let aposta = info.aposta;
    if (aposta > 0 && !apostaValeEntre(info.lugares, motor.time)) {
      aposta = 0;
      this.c.responder(id, true, 'Aposta só vale com gente dos dois lados. Essa vai de graça!');
    }
    if (aposta > 0) {
      const semGrana = humanos.filter((l) => (this.c.reg(l.id)?.carteira ?? 0) < aposta);
      if (semGrana.length) {
        this.c.responder(id, false, `${semGrana.map((l) => l.nome).join(', ')} não tem ${formatarDinheiro(aposta)}.`);
        info.lugares = info.lugares.map((l) => (l.bot ? { id: '', nome: '', bot: false } : l));
        this.publicar(def);
        return;
      }
      for (const l of humanos) {
        const reg = this.c.reg(l.id)!;
        reg.carteira -= aposta;
        this.c.transacao(reg.id, null, aposta, `${motor.nome}: aposta`);
        this.c.carteiraMudou(l.id);
      }
    }
    const seed = Math.floor(Math.random() * 1e9);
    const e = motor.novo(seed);
    const agora = this.c.agora();
    this.rodando.set(def.id, { motor, e, r: mulberry32(seed ^ 0x5bd1), apostaram: aposta ? humanos.map((l) => l.id) : [], proxBot: agora + 1500, vezDesde: agora, vezDe: motor.vez(e), fimEm: 0 });
    info.estado = 'jogando';
    info.pote = aposta * humanos.length;
    info.resultado = '';
    const quem = info.lugares.map((l) => l.nome).join(', ');
    this.c.aviso(`🃏 ${motor.nome} começou na ${def.nome.toLowerCase()}: ${quem}${info.pote ? ` · pote ${formatarDinheiro(info.pote)}` : ''}.`);
    this.publicar(def);
    this.enviarVisoes(def);
  }

  /** Aplica a jogada do lugar `k` (humano, ou bot quando `auto`). */
  private jogar(def: MesaJogoDef, k: number, acao: unknown, auto: boolean): void {
    const ro = this.rodando.get(def.id);
    const info = this.infos.get(def.id)!;
    if (!ro || info.estado !== 'jogando') return;
    if (ro.motor.vez(ro.e) !== k) {
      if (!auto && info.lugares[k].id) this.c.responder(info.lugares[k].id, false, 'Não é sua vez.');
      return;
    }
    if (!acao || typeof acao !== 'object') return;
    const nomes = info.lugares.map((l) => l.nome);
    const erro = ro.motor.aplicar(ro.e, k, acao, nomes);
    if (erro) {
      if (!auto && info.lugares[k].id) this.c.responder(info.lugares[k].id, false, erro);
      return;
    }
    const agora = this.c.agora();
    const v = ro.motor.vez(ro.e);
    if (v !== ro.vezDe) {
      ro.vezDe = v;
      ro.vezDesde = agora;
    }
    ro.proxBot = agora + PAUSA_BOT.min + ro.r() * PAUSA_BOT.extra;
    const venc = ro.motor.vencedor(ro.e);
    if (venc !== null) this.encerrar(def, venc);
    else {
      this.publicar(def);
      this.enviarVisoes(def);
    }
  }

  private encerrar(def: MesaJogoDef, venc: number): void {
    const ro = this.rodando.get(def.id)!;
    const info = this.infos.get(def.id)!;
    const motor = ro.motor;
    const nomesTime = (t: number) => info.lugares.filter((_, k) => motor.time(k) === t).map((l) => l.nome).join(' e ');
    const pago = dividirPote(info.lugares, ro.apostaram, info.aposta, venc, motor.time);
    for (const [id, v] of pago) {
      const reg = this.c.reg(id);
      if (!reg || v <= 0) continue;
      reg.carteira += v;
      this.c.transacao(null, reg.id, v, `${motor.nome}: ${venc < 0 ? 'devolução' : 'prêmio'}`);
      this.c.carteiraMudou(id);
    }
    info.resultado =
      venc < 0
        ? 'Empatou! Cada um leva a sua de volta.'
        : `${nomesTime(venc)} ganharam${info.pote ? (pago.size ? ` e levaram ${formatarDinheiro(info.pote)}` : ' (o pote ficou com a casa)') : ''}!`;
    this.c.aviso(`🃏 ${motor.nome}: ${info.resultado}`);
    info.estado = 'fim';
    info.pote = 0;
    this.publicar(def);
    this.enviarVisoes(def);
    ro.fimEm = this.c.agora();
  }

  /** Volta a mesa para "livre" com os humanos ainda sentados (podem jogar outra). */
  private liberar(def: MesaJogoDef): void {
    const info = this.infos.get(def.id)!;
    this.rodando.delete(def.id);
    info.estado = 'livre';
    info.lugares = info.lugares.map((l) => (l.bot ? { id: '', nome: '', bot: false } : l));
    if (!info.lugares.some((l) => l.id === info.dono)) info.dono = info.lugares.find((l) => l.id)?.id ?? '';
    if (info.aposta && !info.dono) info.aposta = 0;
    this.publicar(def);
  }

  levantar(def: MesaJogoDef, id: string): void {
    const info = this.infos.get(def.id)!;
    const k = info.lugares.findIndex((l) => l.id === id);
    if (k < 0) return;
    const nome = info.lugares[k].nome;
    if (info.estado === 'jogando') {
      // um freguês assume as cartas; quem apostou e saiu perde a aposta
      info.lugares[k] = { id: '', nome: this.nomeBot(info), bot: true };
      if (!info.lugares.some((l) => l.id)) {
        this.c.aviso(`🃏 Todo mundo levantou da ${def.nome.toLowerCase()}. Os fregueses guardaram o jogo.`);
        this.liberar(def);
        return;
      }
      this.c.aviso(`🃏 ${nome} levantou no meio do jogo; ${info.lugares[k].nome} assumiu.`);
    } else info.lugares[k] = { id: '', nome: '', bot: false };
    if (info.dono === id) info.dono = info.lugares.find((l) => l.id && !l.bot)?.id ?? '';
    if (!info.dono) info.aposta = 0;
    this.publicar(def);
    if (info.estado === 'jogando') this.enviarVisoes(def);
  }

  saiu(id: string): void {
    const mid = this.mesaDe(id);
    if (mid) this.levantar(MESAS_JOGO.find((x) => x.id === mid)!, id);
  }

  /** Chamado ~4× por segundo: bots jogam, humano parado demais tem a vez jogada por um bot. */
  tique(): void {
    const agora = this.c.agora();
    for (const def of MESAS_JOGO) {
      const ro = this.rodando.get(def.id);
      const info = this.infos.get(def.id)!;
      if (!ro) continue;
      if (info.estado === 'fim') {
        if (agora - ro.fimEm > 8000) this.liberar(def);
        continue;
      }
      const v = ro.motor.vez(ro.e);
      if (v === null) continue;
      const humano = !!info.lugares[v].id;
      if (humano && agora - ro.vezDesde < TEMPO_VEZ_JOGO) continue;
      if (!humano && agora < ro.proxBot) continue;
      if (humano) this.c.responder(info.lugares[v].id, false, 'Demorou demais: jogaram por você.');
      this.jogar(def, v, ro.motor.bot(ro.e, v, ro.r), true);
    }
  }

  private publicar(def: MesaJogoDef): void {
    const m = this.c.state.jogos.get(def.id)!;
    const info = this.infos.get(def.id)!;
    const ro = this.rodando.get(def.id);
    m.info = JSON.stringify(info);
    m.pub = ro ? JSON.stringify(ro.motor.visao(ro.e, null)) : '';
    m.seq++;
  }

  private enviarVisoes(def: MesaJogoDef): void {
    const ro = this.rodando.get(def.id);
    const info = this.infos.get(def.id)!;
    if (!ro) return;
    const seq = this.c.state.jogos.get(def.id)!.seq;
    info.lugares.forEach((l, k) => {
      if (l.id && !l.bot) this.c.enviar(l.id, MSG.mesaVisao, { mesa: def.id, seq, lugar: k, v: ro.motor.visao(ro.e, k) });
    });
  }
}
