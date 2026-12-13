import * as THREE from 'three';
import {
  APOSTAS_JOGO,
  MESAS_JOGO,
  MOTORES,
  NOMES_BOTS,
  PAUSA_BOT,
  formatarDinheiro,
  infoVazia,
  mesaJogoPerto,
  mulberry32,
  nomeCarta,
  naipeDe,
  VALORES,
  valorDe,
  type InfoMesaJogo,
  type MesaJogoDef,
  type Motor,
  type Pedra,
  type VisaoDamas,
  type VisaoDomino,
  type VisaoTruco,
} from '@boteco/shared';
import type { Rede, VisaoMesaRede } from '../net/Rede';
import type { Physics } from '../physics/Physics';
import { ALTURA_SENTADO, MesaJogo3D } from '../world/MesasJogo3D';
import { esc } from '../ui/Painel';
import { tocar } from '../audio/Sfx';

const EU = '__eu__';

interface Ganchos {
  toast(m: string): void;
  /** Balão de fala em cima de alguém (id do jogador, '__eu__', ou 'bot:<mesa>:<lugar>'). */
  falar(id: string, texto: string): void;
  nome(): string;
}

/** Mesa jogada sem servidor: a mesma regra, com os fregueses de bot. */
class MesaLocal {
  info: InfoMesaJogo;
  e: unknown = null;
  motor: Motor;
  r = mulberry32(Date.now() & 0xffff);
  proxBot = 0;
  fimEm = 0;
  seq = 1;
  constructor(readonly def: MesaJogoDef) {
    this.info = infoVazia(def);
    this.motor = MOTORES[def.tipo];
  }
}

interface EstadoMesa {
  info: InfoMesaJogo | null;
  pub: unknown;
  seq: number;
  /** Minha visão (com a minha mão). */
  minha: { lugar: number; v: unknown; seq: number } | null;
  vezAntes: number | null;
  lanceAntes: string;
}

/**
 * Truco, dominó e damas: senta com G, joga pela tela (mão/pedras/tabuleiro em HTML) e vê a mesa em 3D.
 * Online o servidor manda em tudo; offline a mesma regra roda aqui com bots.
 */
export class JogosMesa {
  readonly mesas3d: MesaJogo3D[];
  rede: Rede | null = null;
  private locais = new Map<string, MesaLocal>();
  private est = new Map<string, EstadoMesa>();
  /** Mesa onde estou sentado (id) e lugar. */
  sentadoEm: { mesa: string; lugar: number } | null = null;

  private el: HTMLDivElement;
  private html = '';
  private coberta = false;
  private selPedra: number | null = null;
  private selCasa: number | null = null;
  private camAlvo = new THREE.Vector3();
  private camPos = new THREE.Vector3();
  private camIni = false;

  constructor(scene: THREE.Scene, fisica: Physics, container: HTMLElement, private g: Ganchos) {
    this.mesas3d = MESAS_JOGO.map((d) => new MesaJogo3D(d, scene, fisica));
    for (const d of MESAS_JOGO) {
      this.locais.set(d.id, new MesaLocal(d));
      this.est.set(d.id, { info: null, pub: null, seq: -1, minha: null, vezAntes: null, lanceAntes: '' });
    }
    this.el = document.createElement('div');
    this.el.className = 'jogo-mesa escondido';
    container.append(this.el);
    this.el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('[data-acao]') as HTMLElement | null;
      if (b && !(b as HTMLButtonElement).disabled) this.acao(b.dataset.acao!);
    });
    window.addEventListener('keydown', (e) => {
      if (!this.sentadoEm || e.repeat || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      const tecla = e.code.startsWith('Digit') ? e.code.slice(5) : e.code.startsWith('Key') ? e.code.slice(3) : e.code;
      const b = this.el.querySelector<HTMLElement>(`[data-tecla="${tecla}"]`);
      if (b && !(b as HTMLButtonElement).disabled && b.dataset.acao) {
        e.preventDefault();
        this.acao(b.dataset.acao);
      }
    });
  }

  get sentado(): boolean {
    return this.sentadoEm !== null;
  }

  trocouRede(rede: Rede | null): void {
    if (this.sentadoEm) this.levantar(true);
    this.rede = rede;
    for (const e of this.est.values()) Object.assign(e, { info: null, pub: null, seq: -1, minha: null });
  }

  /** Mensagem do servidor com a minha mão. */
  receberVisao(m: VisaoMesaRede): void {
    const e = this.est.get(m.mesa);
    if (e && (!e.minha || m.seq >= e.minha.seq)) e.minha = { lugar: m.lugar, v: m.v, seq: m.seq };
  }

  dica(x: number, z: number): string | null {
    if (this.sentadoEm) return null;
    const m = mesaJogoPerto(x, z);
    if (!m) return null;
    const info = this.est.get(m.id)?.info;
    const jogando = info?.estado === 'jogando';
    return `G · sentar no ${MOTORES[m.tipo].nome.toLowerCase()}${jogando ? ' (tem jogo rolando: entra no lugar de um freguês)' : ''}`;
  }

  /** G perto de uma mesa: senta. Devolve true se tratou. */
  acaoG(x: number, z: number): boolean {
    if (this.sentadoEm) {
      this.levantar();
      return true;
    }
    const m = mesaJogoPerto(x, z);
    if (!m) return false;
    if (this.rede) {
      this.rede.mesaJogo({ acao: 'sentar', mesa: m.id, lugar: this.lugarMaisPerto(m, x, z) });
      return true;
    }
    const l = this.locais.get(m.id)!;
    const livres = l.info.lugares.map((lg, k) => (!lg.id && (l.info.estado !== 'jogando' || lg.bot) ? k : -1)).filter((k) => k >= 0);
    if (!livres.length) {
      this.g.toast('Mesa cheia.');
      return true;
    }
    const pref = this.lugarMaisPerto(m, x, z);
    const k = livres.includes(pref) ? pref : livres[0];
    l.info.lugares[k] = { id: EU, nome: this.g.nome(), bot: false };
    l.info.dono ||= EU;
    l.seq++;
    return true;
  }

  private lugarMaisPerto(m: MesaJogoDef, x: number, z: number): number {
    let k = 0;
    let md = Infinity;
    m.lugares.forEach((l, i) => {
      const d = Math.hypot(l.x - x, l.z - z);
      if (d < md) {
        md = d;
        k = i;
      }
    });
    return k;
  }

  levantar(silencioso = false): void {
    const s = this.sentadoEm;
    if (!s) return;
    if (this.rede) this.rede.mesaJogo({ acao: 'levantar', mesa: s.mesa });
    else {
      const l = this.locais.get(s.mesa)!;
      const k = l.info.lugares.findIndex((x) => x.id === EU);
      if (k >= 0) {
        if (l.info.estado === 'jogando') l.info.lugares[k] = { id: '', nome: nomeLivre(l.info), bot: true };
        else l.info.lugares[k] = { id: '', nome: '', bot: false };
        if (!l.info.lugares.some((x) => x.id)) {
          l.e = null;
          l.info = infoVazia(l.def);
        }
        l.info.dono = l.info.lugares.find((x) => x.id)?.id ?? '';
        l.seq++;
      }
    }
    this.sentadoEm = null;
    this.camIni = false;
    if (!silencioso) this.g.toast('Levantou da mesa.');
  }

  private acao(a: string): void {
    const s = this.sentadoEm;
    if (!s) return;
    const [tipo, arg] = a.split(':');
    const def = MESAS_JOGO.find((m) => m.id === s.mesa)!;
    if (tipo === 'levantar') return this.levantar();
    if (tipo === 'comecar') return this.comecar(def);
    if (tipo === 'aposta') {
      if (this.rede) this.rede.mesaJogo({ acao: 'aposta', mesa: def.id, aposta: Number(arg) });
      return;
    }
    if (tipo === 'coberta') {
      this.coberta = !this.coberta;
      return;
    }
    let jogada: unknown = null;
    if (tipo === 'carta') jogada = { t: 'carta', i: Number(arg), coberta: this.coberta || undefined };
    else if (tipo === 'truco' || tipo === 'aceitar' || tipo === 'correr') jogada = { t: tipo };
    else if (tipo === 'onze') jogada = { t: 'onze', jogar: arg === '1' };
    else if (tipo === 'passar') jogada = { t: 'passar' };
    else if (tipo === 'pedra') {
      const v = this.minhaVisao(def.id) as VisaoDomino | null;
      const i = Number(arg);
      const op = (v?.validas ?? []).filter((x) => x.t === 'pedra' && x.i === i) as { t: 'pedra'; i: number; lado: 'esq' | 'dir' }[];
      if (!op.length) return;
      const p = v!.linha.length ? [v!.linha[0][0], v!.linha[v!.linha.length - 1][1]] : null;
      if (op.length > 1 && p && p[0] !== p[1]) {
        this.selPedra = i;
        return;
      }
      jogada = op[0];
    } else if (tipo === 'lado') {
      if (this.selPedra === null) return;
      jogada = { t: 'pedra', i: this.selPedra, lado: arg };
      this.selPedra = null;
    } else if (tipo === 'casa') {
      const n = Number(arg);
      const v = this.minhaVisao(def.id) as VisaoDamas | null;
      if (!v) return;
      const seqs = v.validas;
      if (this.selCasa !== null) {
        const seq = seqs.find((q) => q[0] === this.selCasa && q[q.length - 1] === n);
        if (seq) {
          jogada = { t: 'mover', c: seq };
          this.selCasa = null;
        } else this.selCasa = seqs.some((q) => q[0] === n) ? n : null;
      } else if (seqs.some((q) => q[0] === n)) this.selCasa = n;
      if (!jogada) return;
    }
    if (!jogada) return;
    this.coberta = false;
    if (this.rede) this.rede.mesaJogo({ acao: 'jogar', mesa: def.id, a: jogada });
    else this.jogarLocal(this.locais.get(def.id)!, s.lugar, jogada);
  }

  private comecar(def: MesaJogoDef): void {
    if (this.rede) return void this.rede.mesaJogo({ acao: 'comecar', mesa: def.id });
    const l = this.locais.get(def.id)!;
    if (l.info.estado === 'jogando') return;
    for (let k = 0; k < l.info.lugares.length; k++) if (!l.info.lugares[k].id) l.info.lugares[k] = { id: '', nome: nomeLivre(l.info), bot: true };
    l.e = l.motor.novo(Math.floor(Math.random() * 1e9));
    l.info.estado = 'jogando';
    l.info.resultado = '';
    l.proxBot = performance.now() + 1200;
    l.seq++;
  }

  private jogarLocal(l: MesaLocal, k: number, a: unknown): void {
    if (!l.e || l.info.estado !== 'jogando') return;
    const erro = l.motor.aplicar(l.e, k, a, l.info.lugares.map((x) => x.nome));
    if (erro) {
      if (k === this.sentadoEm?.lugar) this.g.toast(erro);
      return;
    }
    l.proxBot = performance.now() + PAUSA_BOT.min + l.r() * PAUSA_BOT.extra;
    l.seq++;
    const v = l.motor.vencedor(l.e);
    if (v !== null) {
      const nomes = l.info.lugares.filter((_, i) => l.motor.time(i) === v).map((x) => x.nome).join(' e ');
      l.info.resultado = v < 0 ? 'Empatou!' : `${nomes} ganharam!`;
      l.info.estado = 'fim';
      l.fimEm = performance.now();
    }
  }

  private tiqueLocal(): void {
    const agora = performance.now();
    for (const l of this.locais.values()) {
      if (l.info.estado === 'fim' && agora - l.fimEm > 8000) {
        l.info.estado = 'livre';
        l.info.lugares = l.info.lugares.map((x) => (x.bot ? { id: '', nome: '', bot: false } : x));
        l.e = null;
        l.seq++;
      }
      if (l.info.estado !== 'jogando' || !l.e || agora < l.proxBot) continue;
      const v = l.motor.vez(l.e);
      if (v === null || !l.info.lugares[v].bot) continue;
      this.jogarLocal(l, v, l.motor.bot(l.e, v, l.r));
    }
  }

  private minhaVisao(id: string): unknown {
    return this.est.get(id)?.minha?.v ?? null;
  }

  /** Lê o estado (servidor ou local) de cada mesa e reage a mudanças. */
  private sincronizar(meuId: string): void {
    for (const def of MESAS_JOGO) {
      const e = this.est.get(def.id)!;
      let info: InfoMesaJogo | null = null;
      let pub: unknown = null;
      let seq = 0;
      if (this.rede) {
        const m = this.rede.jogos?.get(def.id);
        if (!m) continue;
        seq = m.seq;
        if (seq === e.seq) continue;
        info = m.info ? (JSON.parse(m.info) as InfoMesaJogo) : null;
        pub = m.pub ? JSON.parse(m.pub) : null;
      } else {
        const l = this.locais.get(def.id)!;
        seq = l.seq;
        if (seq === e.seq) continue;
        info = JSON.parse(JSON.stringify(l.info));
        pub = l.e ? l.motor.visao(l.e, null) : null;
        const k = l.info.lugares.findIndex((x) => x.id === EU);
        e.minha = k >= 0 && l.e ? { lugar: k, v: l.motor.visao(l.e, k), seq } : null;
      }
      e.seq = seq;
      e.info = info;
      e.pub = pub;
      // quem jogou (a vez de antes) faz um gesto; grito de truco vira balão
      const vez = (pub as { vez?: number | null } | null)?.vez ?? null;
      const lance = (pub as { lance?: string } | null)?.lance ?? '';
      if (lance && lance !== e.lanceAntes && e.vezAntes !== null && info) {
        const quem = info.lugares[e.vezAntes];
        const fala = grito(lance);
        const idFala = quem?.bot ? `bot:${def.id}:${e.vezAntes}` : quem?.id === meuId || quem?.id === EU ? EU : quem?.id;
        if (fala && idFala) this.g.falar(idFala, fala);
        if (quem?.bot) this.mesas3d.find((m) => m.def.id === def.id)!.gesto(e.vezAntes);
        if (fala && /TRUCO|SEIS|NOVE|DOZE/.test(fala)) tocar('pancada', 0.5);
        else tocar('bola', 0.25);
      }
      e.vezAntes = vez;
      e.lanceAntes = lance;
      // eu sentei / levantaram por mim
      const k = info?.lugares.findIndex((x) => x.id === (this.rede ? meuId : EU)) ?? -1;
      if (k >= 0 && (!this.sentadoEm || this.sentadoEm.mesa !== def.id)) {
        this.sentadoEm = { mesa: def.id, lugar: k };
        this.camIni = false;
        if (document.pointerLockElement) document.exitPointerLock();
        this.g.toast(`Sentou na ${def.nome.toLowerCase()}. G levanta.`);
      } else if (k < 0 && this.sentadoEm?.mesa === def.id) {
        this.sentadoEm = null;
      }
      if (info?.estado !== 'jogando') e.minha = this.rede ? null : e.minha;
      if (info?.estado === 'fim' && info.resultado && this.sentadoEm?.mesa === def.id) this.g.toast(info.resultado);
    }
  }

  /**
   * Por quadro. Devolve onde o jogador deve sentar (ou null) para o Game passar ao Player.
   */
  update(dt: number, meuId: string, caido: boolean): { pos: THREE.Vector3; yaw: number } | null {
    if (!this.rede) this.tiqueLocal();
    this.sincronizar(meuId);
    if (caido && this.sentadoEm) {
      this.levantar(true);
      this.g.toast('Te derrubaram da cadeira!');
    }
    for (const m of this.mesas3d) {
      const e = this.est.get(m.def.id)!;
      m.atualizarFregueses(e.info);
      const meu = this.sentadoEm?.mesa === m.def.id ? this.sentadoEm.lugar : null;
      m.desenhar(e.pub, e.info, meu);
      m.update(dt, (e.pub as { vez?: number | null } | null)?.vez ?? null);
    }
    this.atualizarUi();
    const s = this.sentadoEm;
    if (!s) return null;
    const def = MESAS_JOGO.find((m) => m.id === s.mesa)!;
    const l = def.lugares[s.lugar];
    return { pos: new THREE.Vector3(l.x, def.y + ALTURA_SENTADO, l.z), yaw: l.yaw };
  }

  /** Câmera de quem está sentado: na altura dos olhos, olhando a mesa. Devolve true se assumiu. */
  camera(dt: number, cam: THREE.PerspectiveCamera): boolean {
    const s = this.sentadoEm;
    if (!s) return false;
    const def = MESAS_JOGO.find((m) => m.id === s.mesa)!;
    const l = def.lugares[s.lugar];
    const fx = Math.sin(l.yaw);
    const fz = Math.cos(l.yaw);
    // por cima do ombro, alto: a mesa inteira aparece e as cabeçonas dos vizinhos não tapam
    const recuo = def.tipo === 'damas' ? 0.3 : 0.35;
    const pos = new THREE.Vector3(l.x - fx * recuo, def.y + (def.tipo === 'damas' ? 2.3 : 2.55), l.z - fz * recuo);
    // mira abaixo do tampo: a mesa fica na metade de cima da tela, acima das cartas
    const alvo = new THREE.Vector3(def.x + fx * 0.2, def.y - 0.35, def.z + fz * 0.2);
    const k = this.camIni ? 1 - Math.exp(-dt * 6) : 1;
    this.camIni = true;
    this.camPos.lerp(pos, k);
    this.camAlvo.lerp(alvo, k);
    cam.position.copy(this.camPos);
    cam.lookAt(this.camAlvo);
    return true;
  }

  /** Etiquetas de nome dos fregueses. */
  fregueses(cb: (id: string, nome: string, topo: THREE.Vector3) => void): void {
    const v = new THREE.Vector3();
    for (const m of this.mesas3d)
      for (let k = 0; k < m.def.lugares.length; k++) {
        const nome = m.nomeBot(k);
        if (nome && m.topoBot(k, v)) cb(`bot:${m.def.id}:${k}`, nome, v);
      }
  }

  /** Placar curto para o HUD de quem está perto (ou null). */
  placar(x: number, z: number): string | null {
    const m = this.sentadoEm ? MESAS_JOGO.find((d) => d.id === this.sentadoEm!.mesa)! : mesaJogoPerto(x, z);
    if (!m) return null;
    const e = this.est.get(m.id)!;
    if (!e.pub || !e.info) return null;
    const p = e.pub as { pontos?: [number, number]; pecas?: [number, number] };
    const nomes = (t: number) => e.info!.lugares.filter((_, k) => MOTORES[m.tipo].time(k) === t).map((l) => esc(l.nome)).join(' e ');
    if (p.pontos) return `<b>${MOTORES[m.tipo].nome}</b> ${nomes(0)} <b>${p.pontos[0]}</b> × <b>${p.pontos[1]}</b> ${nomes(1)}`;
    if (p.pecas) return `<b>Damas</b> ${nomes(0)} ⚪${p.pecas[0]} × ⚫${p.pecas[1]} ${nomes(1)}`;
    return null;
  }

  // ───────────────────────────── interface na tela ─────────────────────────────

  private atualizarUi(): void {
    const s = this.sentadoEm;
    let html = '';
    let tipo = '';
    if (s) {
      const def = MESAS_JOGO.find((m) => m.id === s.mesa)!;
      const e = this.est.get(def.id)!;
      html = this.htmlMesa(def, e, s.lugar);
      tipo = def.tipo;
    }
    if (html === this.html) return;
    this.html = html;
    this.el.className = `jogo-mesa jm-${tipo}${html ? '' : ' escondido'}`;
    this.el.innerHTML = html;
  }

  private htmlMesa(def: MesaJogoDef, e: EstadoMesa, lugar: number): string {
    const info = e.info;
    const motor = MOTORES[def.tipo];
    if (!info) return '';
    const cab = `<div class="jm-cab"><b>${motor.nome}</b> <span>${esc(def.nome)}</span><button data-acao="levantar" class="jm-sair">Levantar <kbd>G</kbd></button></div>`;
    if (info.estado !== 'jogando' || !e.pub) {
      const lugares = info.lugares
        .map((l, k) => `<li class="${k === lugar ? 'eu' : ''}">${motor.lugares === 4 ? (motor.time(k) === motor.time(lugar) ? '🤝' : '⚔️') : k === 0 ? '⚪' : '⚫'} ${l.id ? esc(l.nome) : l.bot ? esc(l.nome) : '<i>freguês da casa</i>'}</li>`)
        .join('');
      const souDono = info.dono === (this.rede?.meuId ?? EU);
      const apostas = this.rede
        ? `<div class="jm-apostas">Aposta: ${APOSTAS_JOGO.map((v) => `<button data-acao="aposta:${v}" ${souDono ? '' : 'disabled'} class="${info.aposta === v ? 'sel' : ''}">${v ? formatarDinheiro(v) : 'De graça'}</button>`).join('')}<small>Só vale com gente dos dois lados · B$ de mentirinha</small></div>`
        : '<div class="jm-apostas"><small>Sem servidor: valendo só a honra.</small></div>';
      return `${cab}${info.resultado ? `<div class="jm-resultado">${esc(info.resultado)}</div>` : ''}<ul class="jm-lugares">${lugares}</ul>${apostas}<div class="jm-botoes"><button data-acao="comecar" data-tecla="B" class="forte">Bora começar! <kbd>B</kbd></button></div><small class="jm-dica">Lugar vazio é completado por um freguês da casa.</small>`;
    }
    const minha = e.minha?.lugar === lugar ? e.minha.v : null;
    if (def.tipo === 'truco') return cab + this.htmlTruco(e.pub as VisaoTruco, minha as VisaoTruco | null, lugar, info);
    if (def.tipo === 'domino') return cab + this.htmlDomino(e.pub as VisaoDomino, minha as VisaoDomino | null, lugar, info);
    return cab + this.htmlDamas(e.pub as VisaoDamas, minha as VisaoDamas | null, lugar, info);
  }

  private htmlPlacar(pontos: [number, number], lugar: number, info: InfoMesaJogo, extra = ''): string {
    const t = lugar % 2;
    const nos = info.lugares.filter((_, k) => k % 2 === t).map((l) => esc(l.nome)).join(' & ');
    const eles = info.lugares.filter((_, k) => k % 2 !== t).map((l) => esc(l.nome)).join(' & ');
    return `<div class="jm-placar"><span>Nós <small>${nos}</small></span><b>${pontos[t]}</b><i>×</i><b>${pontos[1 - t]}</b><span>Eles <small>${eles}</small></span>${extra}${info.pote ? `<em>pote ${formatarDinheiro(info.pote)}</em>` : ''}</div>`;
  }

  private htmlTruco(pub: VisaoTruco, v: VisaoTruco | null, lugar: number, info: InfoMesaJogo): string {
    const valor = pub.valor > 1 ? `<em class="jm-valor">vale ${pub.valor}</em>` : '';
    let h = this.htmlPlacar(pub.pontos, lugar, info, valor);
    h += `<div class="jm-lance">${esc(pub.lance)}</div>`;
    if (!v) return h + '<div class="jm-espera">Recebendo as cartas…</div>';
    const minhaVez = v.vez === lugar;
    const mao = (v.maos[lugar] as number[]) ?? [];
    const responder = v.pedido && v.pedido.responde === lugar;
    const onze = v.onze && v.onze.decide === lugar;
    const podeCarta = minhaVez && !responder && !onze && !v.pedido && !v.onze;
    h += `<div class="jm-vira">Vira <span class="carta mini ${corCarta(pub.vira)}">${nomeCarta(pub.vira)}</span> · manilha: <b>${VALORES[(valorDe(pub.vira) + 1) % 10]}</b></div>`;
    h += `<div class="jm-mao">${mao.map((c, i) => `<button class="carta ${corCarta(c)} ${this.coberta ? 'coberta' : ''}" data-acao="carta:${i}" data-tecla="${i + 1}" ${podeCarta ? '' : 'disabled'}><b>${VALORES[valorDe(c)]}</b><span>${nomeCarta(c).slice(-1)}</span><kbd>${i + 1}</kbd></button>`).join('')}</div>`;
    // mão de onze: o parceiro mostra as cartas
    const parc = (lugar + 2) % 4;
    if (Array.isArray(v.maos[parc])) h += `<div class="jm-parceiro">Parceiro: ${(v.maos[parc] as number[]).map((c) => `<span class="carta mini ${corCarta(c)}">${nomeCarta(c)}</span>`).join(' ')}</div>`;
    const b: string[] = [];
    if (onze) b.push('<button data-acao="onze:1" data-tecla="A" class="forte">Jogar a mão de onze <kbd>A</kbd></button>', '<button data-acao="onze:0" data-tecla="X">Correr <kbd>X</kbd></button>');
    else if (responder) {
      b.push(`<button data-acao="aceitar" data-tecla="A" class="forte">Desce! <kbd>A</kbd></button>`, '<button data-acao="correr" data-tecla="X">Corro <kbd>X</kbd></button>');
      if (v.podeTruco) b.push(`<button data-acao="truco" data-tecla="T" class="grito">${nomeAumento(v.pedido!.valor)}! <kbd>T</kbd></button>`);
    } else if (minhaVez) {
      if (v.podeTruco) b.push(`<button data-acao="truco" data-tecla="T" class="grito">${pub.valor === 1 ? 'TRUCO' : nomeAumento(pub.valor)}! <kbd>T</kbd></button>`);
      if (pub.vazas.length > 0) b.push(`<button data-acao="coberta" data-tecla="C" class="${this.coberta ? 'sel' : ''}">Coberta <kbd>C</kbd></button>`);
    }
    h += `<div class="jm-botoes">${b.join('')}</div>`;
    h += `<div class="jm-vez">${minhaVez || responder || onze ? '<b>Sua vez!</b>' : `Vez de ${esc(info.lugares[v.vez ?? 0]?.nome ?? '')}…`}</div>`;
    return h;
  }

  private htmlDomino(pub: VisaoDomino, v: VisaoDomino | null, lugar: number, info: InfoMesaJogo): string {
    let h = this.htmlPlacar(pub.pontos, lugar, info, '<em>até 50</em>');
    h += `<div class="jm-lance">${esc(pub.lance)}</div>`;
    if (!v) return h + '<div class="jm-espera">Recebendo as pedras…</div>';
    const minhaVez = v.vez === lugar;
    const mao = (v.maos[lugar] as Pedra[]) ?? [];
    const validas = new Set(v.validas.filter((a) => a.t === 'pedra').map((a) => (a as { i: number }).i));
    const p = v.linha.length ? `<div class="jm-pontas">Pontas: <b>${v.linha[0][0]}</b> … <b>${v.linha[v.linha.length - 1][1]}</b></div>` : '';
    h += p;
    h += `<div class="jm-mao">${mao
      .map((pd, i) => `<button class="pedra ${this.selPedra === i ? 'sel' : ''}" data-acao="pedra:${i}" data-tecla="${i + 1}" ${minhaVez && validas.has(i) ? '' : 'disabled'}>${pips(pd[0])}<i></i>${pips(pd[1])}<kbd>${i + 1}</kbd></button>`)
      .join('')}</div>`;
    const b: string[] = [];
    if (this.selPedra !== null && minhaVez) b.push('<button data-acao="lado:esq" data-tecla="Q" class="forte">◀ Ponta esquerda <kbd>Q</kbd></button>', '<button data-acao="lado:dir" data-tecla="E" class="forte">Ponta direita ▶ <kbd>E</kbd></button>');
    if (minhaVez && v.validas.some((a) => a.t === 'passar')) b.push('<button data-acao="passar" data-tecla="P" class="forte">Passo! <kbd>P</kbd></button>');
    h += `<div class="jm-botoes">${b.join('')}</div>`;
    h += `<div class="jm-vez">${minhaVez ? '<b>Sua vez!</b>' : `Vez de ${esc(info.lugares[v.vez ?? 0]?.nome ?? '')}…`}</div>`;
    return h;
  }

  private htmlDamas(pub: VisaoDamas, v: VisaoDamas | null, lugar: number, info: InfoMesaJogo): string {
    let h = `<div class="jm-placar"><span>⚪ ${esc(info.lugares[0].nome)}</span><b>${pub.pecas[0]}</b><i>×</i><b>${pub.pecas[1]}</b><span>⚫ ${esc(info.lugares[1].nome)}</span>${info.pote ? `<em>pote ${formatarDinheiro(info.pote)}</em>` : ''}</div>`;
    h += `<div class="jm-lance">${esc(pub.lance)}</div>`;
    const seqs = v?.validas ?? [];
    const minhaVez = pub.vez === lugar;
    const origem = new Set(seqs.map((q) => q[0]));
    const destinos = new Set(this.selCasa !== null ? seqs.filter((q) => q[0] === this.selCasa).map((q) => q[q.length - 1]) : []);
    const casas: string[] = [];
    for (let i = 0; i < 64; i++) {
      // quem joga de pretas vê o tabuleiro virado
      const n = lugar === 1 ? 63 - i : i;
      const l = Math.floor(n / 8);
      const c = n % 8;
      const escura = (l + c) % 2 === 1;
      const p = pub.tab[n];
      const cls = ['casa', escura ? 'escura' : 'clara', origem.has(n) && minhaVez ? 'pode' : '', this.selCasa === n ? 'sel' : '', destinos.has(n) ? 'destino' : '', pub.ultimo?.includes(n) ? 'ultimo' : ''].join(' ');
      const peca = p ? `<i class="peca ${p > 0 ? 'branca' : 'preta'} ${Math.abs(p) === 2 ? 'dama' : ''}"></i>` : '';
      casas.push(escura ? `<button class="${cls}" data-acao="casa:${n}" ${minhaVez ? '' : 'disabled'}>${peca}</button>` : `<span class="${cls}"></span>`);
    }
    h += `<div class="jm-tabuleiro">${casas.join('')}</div>`;
    h += `<div class="jm-vez">${minhaVez ? `<b>Sua vez!</b> Clique na peça e depois na casa (comer é obrigatório).` : `Vez de ${esc(info.lugares[pub.vez ?? 0]?.nome ?? '')}…`}</div>`;
    return h;
  }
}

function nomeLivre(info: InfoMesaJogo): string {
  return NOMES_BOTS.find((n) => !info.lugares.some((l) => l.nome === n)) ?? 'Freguês';
}

const corCarta = (c: number) => (naipeDe(c) === 0 || naipeDe(c) === 2 ? 'vermelha' : 'preta');
const nomeAumento = (v: number) => ({ 3: 'SEIS', 6: 'NOVE', 9: 'DOZE' })[v] ?? 'TRUCO';

/** O que a pessoa grita (balão) a partir do lance. */
function grito(lance: string): string | null {
  const m = lance.match(/: (TRUCO|SEIS|NOVE|DOZE)!/);
  if (m) return `${m[1]}!`;
  if (/: desce!/.test(lance)) return 'Desce!';
  if (/ correu/.test(lance)) return 'Corro…';
  if (/topou a mão de onze/.test(lance)) return 'Bora!';
  if (/ passou\./.test(lance)) return 'Passo!';
  if (/ bateu!/.test(lance)) return 'Bati! 💥';
  if (/virou dama/.test(lance)) return 'Dama!';
  if (/ganhou!/.test(lance)) return 'Ganhei!';
  return null;
}

/** Pontinhos de uma metade da pedra em HTML. */
function pips(n: number): string {
  return `<span class="pips p${n}">${'<i></i>'.repeat(n)}</span>`;
}
