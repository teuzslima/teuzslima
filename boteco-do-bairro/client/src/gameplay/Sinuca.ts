import * as THREE from 'three';
import {
  APOSTAS,
  IDS_MESAS,
  MESA,
  MESAS_SINUCA,
  arrumar,
  brancaValida,
  formatarDinheiro,
  julgar,
  mesaPerto,
  novaPartida,
  pote,
  restantes,
  simular,
  type Bolas,
  type EventoSinuca,
  type MesaId,
  type Partida,
} from '@boteco/shared';
import type { Input } from '../core/Input';
import type { Rede, TacadaRede } from '../net/Rede';
import { MesaSinuca3D } from '../world/MesaSinuca3D';
import { esc, type Painel } from '../ui/Painel';

/** Como uma mesa aparece para o cliente (vinda do servidor ou da mesa de treino). */
interface Visao {
  estado: string;
  a: string;
  b: string;
  nomeA: string;
  nomeB: string;
  aposta: number;
  partida: Partida | null;
  seq: number;
  ocupadaAte: number;
}

const LIVRE: Visao = { estado: 'livre', a: '', b: '', nomeA: '', nomeB: '', aposta: 0, partida: null, seq: 0, ocupadaAte: 0 };
const EU = '__eu__';
const RACK = arrumar(0);

export interface AvisosSinuca {
  toast(msg: string): void;
  som(tipo: EventoSinuca['tipo'] | 'tacada', forca: number, pos: THREE.Vector3): void;
}

/**
 * Sinuca no cliente: desenha as mesas, abre o painel (desafiar/aceitar/desistir),
 * e o modo de mira (câmera baixa atrás da branca, segurar ESPAÇO para dar força).
 * Online o servidor simula e manda a trajetória; sozinho é treino com a mesma física.
 */
export class Sinuca {
  readonly mesas = new Map<MesaId, MesaSinuca3D>();
  rede: Rede | null = null;
  /** Mesa de treino (offline). */
  private treino = new Map<MesaId, Visao>();
  private vistos = new Map<MesaId, number>();
  private cacheJson = new Map<MesaId, { json: string; p: Partida | null }>();
  /** Mira ativa. `espera` > 0: já bateu e está esperando a trajetória do servidor. */
  private mira: { mesa: MesaId; ang: number; forca: number; carregando: boolean; branca: [number, number] | null; espera: number } | null = null;
  private camPos = new THREE.Vector3();
  private camAlvo = new THREE.Vector3();
  private camIniciou = false;
  private lancePendente = new Map<MesaId, string>();
  private segurouEm = 0;

  constructor(
    scene: THREE.Scene,
    yPano: number,
    private painel: Painel,
    private avisos: AvisosSinuca,
  ) {
    for (const id of IDS_MESAS) {
      const m = MESAS_SINUCA[id];
      const t = new MesaSinuca3D(id, m.x, yPano, m.z, scene);
      t.aoSom = (tipo, f, pos) => this.avisos.som(tipo, f, pos);
      t.mostrar(RACK);
      this.mesas.set(id, t);
    }
    painel.aoAcao = (a) => this.acaoPainel(a);
  }

  get mirando(): boolean {
    return this.mira !== null;
  }

  private meuId(): string {
    return this.rede?.meuId ?? EU;
  }

  private visao(id: MesaId): Visao {
    if (!this.rede?.pronto) return this.treino.get(id) ?? LIVRE;
    const m = this.rede.mesas.get(id);
    if (!m) return LIVRE;
    let c = this.cacheJson.get(id);
    if (!c || c.json !== m.partida) {
      let p: Partida | null = null;
      try {
        p = m.partida ? (JSON.parse(m.partida) as Partida) : null;
      } catch {
        /* partida corrompida: mostra a mesa vazia */
      }
      c = { json: m.partida, p };
      this.cacheJson.set(id, c);
    }
    return { estado: m.estado, a: m.a, b: m.b, nomeA: m.nomeA, nomeB: m.nomeB, aposta: m.aposta, partida: c.p, seq: m.seq, ocupadaAte: m.ocupadaAte };
  }

  /** Rede caiu ou voltou: zera o treino e a mira. */
  trocouRede(rede: Rede | null): void {
    this.rede = rede;
    this.treino.clear();
    this.vistos.clear();
    this.sairMira();
    if (this.painel.dono.startsWith('sinuca')) this.painel.fechar();
  }

  private ehVez(v: Visao): boolean {
    if (v.estado !== 'jogando' || !v.partida || v.partida.vencedor !== null) return false;
    return (v.partida.vez === 0 ? v.a : v.b) === this.meuId();
  }

  private nomeDaVez(v: Visao): string {
    if (!v.partida) return '';
    return v.partida.vez === 0 ? v.nomeA : v.nomeB;
  }

  /** Dica no rodapé quando está perto de uma mesa. */
  dica(x: number, z: number): string | null {
    const id = mesaPerto(x, z);
    if (!id) return null;
    const v = this.visao(id);
    const eu = this.meuId();
    if (v.estado === 'livre') return this.rede ? 'G · sinuca: desafiar alguém' : 'G · treinar sinuca';
    if (v.estado === 'desafio') return v.a === eu ? 'Esperando alguém aceitar · G cancela' : `G · aceitar a sinuca de ${v.nomeA}${v.aposta ? ` (${formatarDinheiro(v.aposta)})` : ''}`;
    if (v.estado === 'jogando') {
      if (this.ehVez(v) && !this.mesas.get(id)!.animando) return 'G · mirar e jogar';
      if (v.a === eu || v.b === eu) return `Vez de ${this.nomeDaVez(v)} · G para desistir`;
      return `${v.nomeA} × ${v.nomeB} na sinuca`;
    }
    return null;
  }

  /** Placar da partida perto (para o HUD). */
  placar(x: number, z: number): string | null {
    let id = this.mira?.mesa ?? null;
    if (!id) for (const m of IDS_MESAS) if (Math.hypot(x - MESAS_SINUCA[m].x, z - MESAS_SINUCA[m].z) < 6) id = m;
    if (!id) return null;
    const v = this.visao(id);
    if ((v.estado !== 'jogando' && v.estado !== 'fim') || !v.partida) return null;
    const p = v.partida;
    const g = (k: 0 | 1) => {
      const gr = p.grupos[k];
      return gr ? ` (${gr} · ${restantes(p.bolas, gr)})` : '';
    };
    const vez = p.vencedor !== null ? `🏆 ${p.vencedor === 0 ? v.nomeA : v.nomeB}` : `vez de ${this.nomeDaVez(v)}${p.bolaNaMao ? ' · bola na mão' : ''}`;
    const pt = v.aposta ? ` · pote ${formatarDinheiro(pote(v.aposta))}` : '';
    return `🎱 ${esc(v.nomeA)}${g(0)} × ${esc(v.nomeB)}${g(1)} · ${vez}${pt}`;
  }

  /** G perto da mesa. Devolve true se tratou. */
  acaoG(x: number, z: number): boolean {
    const id = mesaPerto(x, z);
    if (!id) return false;
    const v = this.visao(id);
    const eu = this.meuId();
    if (v.estado === 'jogando' && this.ehVez(v)) {
      if (this.mesas.get(id)!.animando || (this.rede && this.rede.agoraServidor() < v.ocupadaAte)) return true;
      this.entrarMira(id, v);
      return true;
    }
    if (v.estado === 'jogando' && v.a !== eu && v.b !== eu) {
      this.avisos.toast(`${v.nomeA} × ${v.nomeB} jogando. Espere a mesa vagar.`);
      return true;
    }
    this.abrirPainel(id);
    return true;
  }

  /** Carteira de agora (para o painel). */
  carteiraAtual: () => number = () => 0;

  private abrirPainel(id: MesaId): void {
    this.painel.abrir(`sinuca:${id}`, this.htmlPainel(id));
  }

  private htmlPainel(id: MesaId): string {
    const v = this.visao(id);
    const eu = this.meuId();
    const nome = MESAS_SINUCA[id].nome;
    const topo = `<div class="loja-topo"><h2>🎱 ${nome}</h2><span class="loja-carteira">${formatarDinheiro(this.carteiraAtual())}</span></div><div class="loja-msg"></div>`;
    const regras = `<div class="loja-aviso">Bola 8 simplificada: quem encaçapa primeiro escolhe lisas ou listradas. Limpe o seu grupo e mate a 8. Branca na caçapa ou bola errada é falta (bola na mão para o outro).<br>Na mira: mouse ou A/D giram, segure <kbd>ESPAÇO</kbd> para a força e solte para bater. Com bola na mão, W/S/A/D mexem a branca.</div>`;
    if (!this.rede) {
      return `${topo}<div class="loja-itens painel-um"><button data-acao="treinar" data-tecla="1"><kbd>1</kbd><span class="loja-ico">🎱</span><span class="loja-nome">Treinar sozinho<small>Sem servidor: você joga as duas vezes</small></span><b></b></button></div>${regras}`;
    }
    if (v.estado === 'livre') {
      const botoes = APOSTAS.map(
        (a, k) =>
          `<button data-acao="desafiar:${a}" data-tecla="${k + 1}" ${a > this.carteiraAtual() ? 'disabled' : ''}><kbd>${k + 1}</kbd><span class="loja-ico">${a ? '💰' : '🤝'}</span><span class="loja-nome">${a ? `Valendo ${formatarDinheiro(a)}` : 'Amistoso'}<small>${a ? `pote de ${formatarDinheiro(pote(a))}` : 'só pela honra'}</small></span><b></b></button>`,
      ).join('');
      return `${topo}<p class="painel-txt">Chame alguém para uma partida. Quem aceitar tem que cobrir a aposta.</p><div class="loja-itens">${botoes}</div>${regras}`;
    }
    if (v.estado === 'desafio') {
      if (v.a === eu) return `${topo}<p class="painel-txt">Esperando alguém aceitar${v.aposta ? ` (${formatarDinheiro(v.aposta)})` : ''}…</p><div class="loja-itens painel-um"><button data-acao="desistir" data-tecla="1"><kbd>1</kbd><span class="loja-ico">✋</span><span class="loja-nome">Cancelar desafio<small></small></span><b></b></button></div>`;
      return `${topo}<p class="painel-txt"><b>${esc(v.nomeA)}</b> chamou para a sinuca${v.aposta ? ` valendo <b>${formatarDinheiro(v.aposta)}</b>` : ''}.</p><div class="loja-itens painel-um"><button data-acao="aceitar" data-tecla="1" ${v.aposta > this.carteiraAtual() ? 'disabled' : ''}><kbd>1</kbd><span class="loja-ico">🎱</span><span class="loja-nome">Aceitar<small>${v.aposta ? `você aposta ${formatarDinheiro(v.aposta)}` : 'amistoso'}</small></span><b></b></button></div>${regras}`;
    }
    const jogando = v.a === eu || v.b === eu;
    return `${topo}<p class="painel-txt">${this.placar(MESAS_SINUCA[id].x, MESAS_SINUCA[id].z) ?? ''}</p>${v.partida ? `<p class="painel-txt">${esc(v.partida.lance)}</p>` : ''}${
      jogando ? `<div class="loja-itens painel-um"><button data-acao="desistir" data-tecla="1"><kbd>1</kbd><span class="loja-ico">🏳️</span><span class="loja-nome">Desistir<small>${v.aposta ? 'o pote fica com o outro' : 'entregar a partida'}</small></span><b></b></button></div>` : ''
    }`;
  }

  private acaoPainel(a: string): void {
    const dono = this.painel.dono;
    if (!dono.startsWith('sinuca:')) return;
    const id = dono.slice(7) as MesaId;
    if (a === 'treinar') {
      this.treino.set(id, { ...LIVRE, estado: 'jogando', a: EU, b: EU, nomeA: 'Você', nomeB: 'Você', partida: novaPartida(Math.floor(Math.random() * 1e9)), seq: (this.treino.get(id)?.seq ?? 0) + 1 });
      this.painel.fechar();
      this.entrarMira(id, this.visao(id));
      return;
    }
    if (!this.rede) return;
    if (a.startsWith('desafiar:')) this.rede.sinuca('desafiar', id, Number(a.slice(9)));
    else if (a === 'aceitar') this.rede.sinuca('aceitar', id);
    else if (a === 'desistir') this.rede.sinuca('desistir', id);
    this.painel.fechar();
  }

  private entrarMira(id: MesaId, v: Visao): void {
    if (!v.partida) return;
    this.painel.fechar();
    const b0 = v.partida.bolas[0] ?? [-0.56, 0];
    // mira inicial: para o centro do triângulo/da mesa
    const ang = Math.atan2(-b0[1], (b0[0] < 0.3 ? 0.56 : -0.56) - b0[0]);
    this.mira = { mesa: id, ang, forca: 0, carregando: false, branca: v.partida.bolaNaMao ? [b0[0], b0[1]] : null, espera: 0 };
    this.camIniciou = false;
    if (document.pointerLockElement === null) document.querySelector('canvas')?.requestPointerLock?.();
  }

  sairMira(): void {
    if (!this.mira) return;
    this.mesas.get(this.mira.mesa)?.esconderMira();
    this.mira = null;
  }

  /** Chegou uma tacada (servidor). */
  receberTacada(t: TacadaRede): void {
    const mesa = this.mesas.get(t.mesa);
    if (!mesa) return;
    this.lancePendente.set(t.mesa, t.lance);
    this.avisos.som('tacada', 0.8, mesa.centro);
    if (this.mira?.mesa === t.mesa) this.mira.espera = 0;
    mesa.animar(t.quadros, t.eventos, () => this.fimAnimacao(t.mesa));
    this.vistos.set(t.mesa, t.seq);
  }

  private fimAnimacao(id: MesaId): void {
    const v = this.visao(id);
    if (v.partida) this.mesas.get(id)!.mostrar(v.partida.bolas);
    const lance = this.lancePendente.get(id);
    this.lancePendente.delete(id);
    const eu = this.meuId();
    // quem está jogando (ou olhando de perto) vê o lance
    if (lance && (v.a === eu || v.b === eu || this.mira?.mesa === id)) this.avisos.toast(lance);
    if (this.mira?.mesa === id && !this.ehVez(v)) this.sairMira();
    else if (this.mira?.mesa === id && v.partida) {
      this.mira.branca = v.partida.bolaNaMao && v.partida.bolas[0] ? [v.partida.bolas[0][0], v.partida.bolas[0][1]] : null;
      this.mira.forca = 0;
    }
  }

  /** Tacada no treino (offline): mesma física e mesmas regras, aqui mesmo. */
  private tacadaLocal(id: MesaId, ang: number, forca: number, branca: [number, number] | null): void {
    const v = this.treino.get(id);
    if (!v?.partida) return;
    const bolas: Bolas = v.partida.bolas.map((b) => (b ? [b[0], b[1]] : null));
    if (branca && v.partida.bolaNaMao) bolas[0] = branca;
    const r = simular(bolas, ang, forca);
    const nova = julgar({ ...v.partida, bolas }, r, ['Você', 'Você']);
    const seq = v.seq + 1;
    this.treino.set(id, { ...v, partida: nova, seq });
    this.receberTacada({ mesa: id, seq, quadros: r.quadros, eventos: r.eventos, lance: nova.vencedor !== null ? (nova.vencedor === nova.vez ? 'Matou a 8! Treino encerrado.' : 'A 8 caiu antes da hora. Treino encerrado.') : nova.lance, branca });
    if (nova.vencedor !== null)
      setTimeout(() => {
        if (this.treino.get(id)?.seq === seq) this.treino.delete(id);
      }, r.duracao * 1000 + 4000);
  }

  /**
   * Por quadro: mostra as bolas, anima, e no modo de mira lê o input e controla a câmera.
   * Devolve true quando a câmera é da sinuca neste quadro.
   */
  update(dt: number, input: Input, camera: THREE.PerspectiveCamera): boolean {
    for (const id of IDS_MESAS) {
      const mesa = this.mesas.get(id)!;
      const v = this.visao(id);
      if (!mesa.animando && this.vistos.get(id) !== v.seq) {
        this.vistos.set(id, v.seq);
        mesa.mostrar(v.partida?.bolas ?? RACK);
      }
      mesa.update(dt);
    }
    if (this.painel.aberto && this.painel.dono.startsWith('sinuca:')) this.painel.mostrar(this.htmlPainel(this.painel.dono.slice(7) as MesaId));

    const m = this.mira;
    if (!m) return false;
    const mesa = this.mesas.get(m.mesa)!;
    const v = this.visao(m.mesa);
    m.espera = Math.max(0, m.espera - dt);
    if (v.estado !== 'jogando' || !v.partida || (!this.ehVez(v) && !mesa.animando && m.espera <= 0)) {
      this.sairMira();
      return false;
    }
    if (input.consumir('comprar')) {
      this.sairMira();
      return false;
    }
    const mouse = input.lerMouse();
    const anim = mesa.animando || m.espera > 0;
    if (!anim) {
      m.ang -= mouse.dx * 0.0022 * (input.correndo ? 0.25 : 1);
      m.ang -= input.camX * dt * 0.5;
      // com bola na mão, WASD mexe a branca; sem, A/D giram a mira devagar
      const bolas: Bolas = v.partida.bolas.map((b) => (b ? [b[0], b[1]] : null));
      if (m.branca) {
        const fx = Math.cos(m.ang);
        const fz = Math.sin(m.ang);
        const passo = dt * 0.5;
        const nx = m.branca[0] + (fx * input.frente - fz * input.lado) * passo;
        const nz = m.branca[1] + (fz * input.frente + fx * input.lado) * passo;
        const lim = (a: number, h: number) => Math.max(-h, Math.min(h, a));
        const cand: [number, number] = [lim(nx, MESA.comp / 2 - MESA.raio), lim(nz, MESA.larg / 2 - MESA.raio)];
        if (brancaValida(bolas, cand[0], cand[1])) m.branca = cand;
        bolas[0] = m.branca;
        mesa.mostrar(bolas);
      } else m.ang -= input.lado * dt * 0.7;
      // força: segura e solta
      if (input.segurandoPrincipal) {
        // força pelo tempo real segurando (não depende do fps)
        if (!m.carregando) this.segurouEm = performance.now();
        m.carregando = true;
        m.forca = Math.min(1, (performance.now() - this.segurouEm) / 1300);
      } else if (m.carregando) {
        m.carregando = false;
        if (m.forca > 0.03) {
          this.bater(m.mesa, m.ang, m.forca, m.branca);
          m.espera = this.rede ? 2 : 0;
        }
        m.forca = 0;
      }
      // (se acabou de bater, a mira some até as bolas pararem)
      if (!mesa.animando && m.espera <= 0) mesa.mirar(bolas, m.ang, m.forca);
    }
    input.limparAcoes();

    // câmera: baixa atrás da branca; enquanto as bolas rolam, sobe para ver a mesa
    const b0 = v.partida.bolas[0] ?? [0, 0];
    const bx = m.branca?.[0] ?? b0[0];
    const bz = m.branca?.[1] ?? b0[1];
    const dx = Math.cos(m.ang);
    const dz = Math.sin(m.ang);
    const branca = mesa.mundo(bx, bz);
    const pos = new THREE.Vector3();
    const alvo = new THREE.Vector3();
    if (anim) {
      pos.copy(mesa.centro).add(new THREE.Vector3(-dx * 1.2, 1.6, -dz * 1.2));
      alvo.copy(mesa.centro);
    } else {
      pos.copy(branca).add(new THREE.Vector3(-dx * 0.85, 0.32, -dz * 0.85));
      alvo.copy(branca).add(new THREE.Vector3(dx * 0.45, 0, dz * 0.45));
    }
    if (!this.camIniciou) {
      this.camPos.copy(camera.position);
      this.camAlvo.copy(alvo);
      this.camIniciou = true;
    }
    const k = 1 - Math.exp(-dt * 7);
    this.camPos.lerp(pos, k);
    this.camAlvo.lerp(alvo, k);
    camera.position.copy(this.camPos);
    camera.lookAt(this.camAlvo);
    return true;
  }

  /** Força 0..1 carregando (para a barra do HUD), ou null fora da mira. */
  get forca(): number | null {
    return this.mira && !this.mesas.get(this.mira.mesa)?.animando ? this.mira.forca : null;
  }

  private bater(id: MesaId, ang: number, forca: number, branca: [number, number] | null): void {
    this.mesas.get(id)!.esconderMira();
    if (this.rede) this.rede.tacada(id, ang, forca, branca ?? undefined);
    else this.tacadaLocal(id, ang, forca, branca);
  }
}
