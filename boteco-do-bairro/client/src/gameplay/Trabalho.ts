import * as THREE from 'three';
import {
  ALCANCE_TRABALHO,
  XADREZ,
  COPO,
  DEF_CONSUMIVEIS,
  EMPREGOS,
  Expediente,
  IDS_EMPREGOS,
  LOJAS,
  MINIJOGO_MIN_MS,
  PEDIDOS_GARCOM,
  PRECO_LICENCA,
  PRODUTOS,
  formatarDinheiro,
  lojaPerto,
  nivel,
  noBar,
  qualidadeCopo,
  xpProximo,
  type Consumivel,
  type EmpregoId,
  type PessoaCtx,
  type Tarefa,
} from '@boteco/shared';
import type { Character } from '../entities/Character';
import type { Rede, TrabPerfilRede } from '../net/Rede';
import { Npcs3D, type NpcDesenho } from '../world/Npcs3D';
import { criarCarrinho, criarOrelhao, criarXadrez, placaLicenca, pontaLanterna, vestirFarda } from '../world/Farda';
import { esc, type Painel } from '../ui/Painel';
import { tocar } from '../audio/Sfx';
import type { EconomiaLocal } from './Economia';

/** Alguém que o trabalho precisa ver (eu ou outro jogador). */
export interface PessoaTrab {
  id: string;
  nome: string;
  char: Character;
  pos: THREE.Vector3;
  yaw: number;
  emprego: string;
  licenca: boolean;
  apagado: boolean;
  detido?: boolean;
}

interface Avisos {
  toast(m: string): void;
  resposta(ok: boolean, msg: string): void;
  radio(texto: string): void;
  falar(id: string, texto: string): void;
}

const ID_LOCAL = '__eu__';
const CHAVE = 'boteco.empregos';
const RAIO_PAINEL = 0.6;

type Mini = { tipo: 'copo'; nivel: number; enchendo: boolean; inicio: number; item: string } | { tipo: 'acalmar'; seq: string[]; i: number; erros: number; inicio: number; fim: number };

/**
 * M5: empregos no cliente. Sozinho, roda o mesmo Expediente do servidor aqui; numa sala, só lê o estado
 * (NPCs, quadro de tarefas, fardas) e manda as ações. T é a tecla do trabalho.
 */
export class Trabalho {
  readonly npcs: Npcs3D;
  private local: Expediente | null = null;
  rede: Rede | null = null;
  private perfil: TrabPerfilRede = { emprego: null, xp: {}, licencaAte: 0, bandeja: null, mini: null, ganho: 0, advertencias: 0, bloqueadoAte: 0, agora: 0 };
  private desvioRelogio = 0;
  private tarefas: Tarefa[] = [];
  private tarefasJson = '';
  private mini: Mini | null = null;
  private miniEl: HTMLDivElement;
  private hudEl: HTMLDivElement;
  private fardas = new WeakMap<Character, string>();
  private carrinhos = new Map<string, THREE.Group>();
  private marcadores = new Map<number, THREE.Sprite>();
  private texMarcador = new Map<string, THREE.Texture>();
  private lanterna: THREE.SpotLight;
  private t = 0;
  private eu: PessoaTrab | null = null;
  private outros: PessoaTrab[] = [];
  private dicaAtual: string | null = null;
  private ultimoTique = 0;
  private ultimoMini = 0;

  constructor(
    private scene: THREE.Scene,
    container: HTMLElement,
    private painel: Painel,
    private avisos: Avisos,
  ) {
    this.npcs = new Npcs3D(scene);
    this.miniEl = document.createElement('div');
    this.miniEl.className = 'trab-mini escondido';
    this.hudEl = document.createElement('div');
    this.hudEl.className = 'trab-hud escondido';
    container.append(this.miniEl, this.hudEl);
    // orelhão do beco e o xadrez da Guarda
    const orelhao = criarOrelhao();
    orelhao.position.set(EMPREGOS.aviaozinho.ponto.x, 0.15, EMPREGOS.aviaozinho.ponto.z - 0.6);
    const xadrez = criarXadrez();
    xadrez.position.set(XADREZ.x, 0.15, XADREZ.z);
    scene.add(orelhao, xadrez);
    this.lanterna = new THREE.SpotLight('#fff1c4', 0, 14, 0.42, 0.5, 1.4);
    this.lanterna.castShadow = false;
    scene.add(this.lanterna, this.lanterna.target);
    // minijogos: teclado e mouse direto (o resto do jogo fica parado)
    const segura = (on: boolean) => {
      if (this.mini?.tipo === 'copo') this.mini.enchendo = on;
      if (this.mini?.tipo === 'copo' && !on && this.mini.nivel > 0.02) this.fecharCopo();
    };
    window.addEventListener('keydown', (e) => {
      if (!this.mini || e.repeat || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (this.mini.tipo === 'copo' && (e.code === 'Space' || e.code === 'KeyT')) {
        e.preventDefault();
        segura(true);
      } else if (this.mini.tipo === 'acalmar') {
        const k = { KeyW: 'W', KeyA: 'A', KeyS: 'S', KeyD: 'D', ArrowUp: 'W', ArrowLeft: 'A', ArrowDown: 'S', ArrowRight: 'D' }[e.code];
        if (k) {
          e.preventDefault();
          this.teclaAcalmar(k);
        }
      }
    });
    window.addEventListener('keyup', (e) => {
      if (this.mini?.tipo === 'copo' && (e.code === 'Space' || e.code === 'KeyT')) segura(false);
    });
    this.miniEl.addEventListener('pointerdown', () => segura(true));
    window.addEventListener('pointerup', () => segura(false));
    this.painel.aoAcao = ((antes) => (a: string) => (this.painel.dono.startsWith('trab:') ? this.aoPainel(a) : antes(a)))(this.painel.aoAcao);
  }

  // ───────────── modo ─────────────

  /** Sem sala: simula aqui, com a carteira local. */
  usarLocal(eco: EconomiaLocal, nome: () => string): void {
    this.rede = null;
    let salvo: { xp?: Record<string, number>; licencaAte?: number } = {};
    try {
      salvo = JSON.parse(localStorage.getItem(CHAVE) ?? '{}');
    } catch {
      /* sem histórico */
    }
    const ex = new Expediente(
      {
        pagar: (_id, v) => eco.ganhar(v),
        cobrar: (_id, v) => eco.gastar(v),
        darItem: (_id, item) => eco.receberItem(item),
        acordar: () => {},
        responder: (_id, ok, msg) => this.avisos.resposta(ok, msg),
        radio: (e, texto) => {
          if (this.local?.trab.get(ID_LOCAL)?.emprego === e) this.ouvirRadio(texto);
        },
        mudou: () => {
          const s = this.local?.salvavel(ID_LOCAL);
          if (s) localStorage.setItem(CHAVE, JSON.stringify(s));
        },
      },
      Math.floor(Math.random() * 1e6),
    );
    ex.entrar(ID_LOCAL, salvo as never);
    this.local = ex;
    void nome;
    this.mini = null;
    this.miniEl.classList.add('escondido');
  }

  trocouRede(rede: Rede | null): void {
    this.rede = rede;
    if (rede) {
      this.local = null;
      this.mini = null;
      this.miniEl.classList.add('escondido');
      this.perfil = { ...this.perfil, emprego: null, bandeja: null, mini: null };
    }
    for (const c of this.carrinhos.values()) this.scene.remove(c);
    this.carrinhos.clear();
  }

  receberPerfil(p: TrabPerfilRede): void {
    const antes = this.perfil;
    this.perfil = p;
    this.desvioRelogio = p.agora - Date.now();
    if (this.painel.aberto && this.painel.dono.startsWith('trab:')) this.redesenharPainel();
    // o servidor abriu um minijogo
    if (p.mini && !antes.mini) this.abrirMini(p.mini.tipo, p.mini.seq, p.bandeja?.item ?? this.itemDaTarefa(p.mini.tarefa));
    if (!p.mini && this.mini && !antes.mini) {
      /* minijogo local já fechado */
    }
    if (p.emprego && nivel(p.xp[p.emprego] ?? 0) > nivel(antes.xp[p.emprego] ?? 0) && antes.emprego === p.emprego) {
      this.avisos.toast(`Subiu de nível! ${EMPREGOS[p.emprego as EmpregoId].nome}: nível ${nivel(p.xp[p.emprego] ?? 0)}`);
      tocar('caixa', 0.7);
    }
  }

  ouvirRadio(texto: string): void {
    tocar('radio', 0.7);
    this.avisos.radio(texto);
  }

  private get meuId(): string {
    return this.rede?.meuId ?? ID_LOCAL;
  }

  private agora(): number {
    return this.rede ? Date.now() + this.desvioRelogio : Date.now();
  }

  private meuPerfil(): TrabPerfilRede {
    if (!this.local) return this.perfil;
    const t = this.local.trab.get(ID_LOCAL)!;
    return {
      emprego: t.emprego,
      xp: t.xp,
      licencaAte: t.licencaAte,
      bandeja: t.bandeja,
      mini: t.mini ? { tipo: t.mini.tipo, seq: t.mini.seq, tarefa: t.mini.tarefa } : null,
      ganho: t.ganho,
      carga: t.carga,
      detidoAte: t.detidoAte,
      passagens: t.passagens,
      advertencias: t.advertencias,
      bloqueadoAte: t.bloqueadoAte,
      agora: Date.now(),
    };
  }

  get emprego(): EmpregoId | null {
    return (this.meuPerfil().emprego as EmpregoId | null) ?? null;
  }

  /** Item que vai na bandeja (o Game mostra na mão). */
  get bandeja(): string {
    return this.meuPerfil().bandeja?.item ?? '';
  }

  /** Segundos que faltam no xadrez (0 = livre). */
  detidoSeg(): number {
    const ate = this.meuPerfil().detidoAte ?? 0;
    return Math.max(0, Math.ceil((ate - this.agora()) / 1000));
  }

  get minijogo(): boolean {
    return this.mini !== null;
  }

  private enviar(msg: Record<string, unknown>): void {
    if (this.rede) this.rede.trabalho(msg);
    else if (this.local && this.eu) {
      const antesMini = this.local.trab.get(ID_LOCAL)?.mini;
      this.local.acao(ID_LOCAL, msg, this.pessoasLocal());
      const t = this.local.trab.get(ID_LOCAL)!;
      if (t.mini && t.mini !== antesMini) this.abrirMini(t.mini.tipo, t.mini.seq, this.itemDaTarefa(t.mini.tarefa));
    }
  }

  private pessoasLocal(): PessoaCtx[] {
    const e = this.eu;
    return e ? [{ id: ID_LOCAL, nome: e.nome, x: e.pos.x, z: e.pos.z, apagado: e.apagado }] : [];
  }

  private itemDaTarefa(id: number): string {
    return (this.tarefas.find((t) => t.id === id)?.item as string) || 'cerveja';
  }

  // ───────────── quadro ─────────────

  update(dt: number, eu: PessoaTrab, outros: PessoaTrab[], cam: THREE.Camera, noite: boolean): void {
    this.t += dt;
    this.eu = { ...eu, id: this.meuId };
    this.outros = outros;
    // simulação / leitura do estado
    let lista: NpcDesenho[] = [];
    if (this.local) {
      // relógio real (o quadro limita o dt quando o FPS cai; a simulação não deve atrasar)
      const agora = Date.now();
      this.local.tique(Math.min(1, (agora - (this.ultimoTique || agora)) / 1000), agora, this.pessoasLocal());
      this.ultimoTique = agora;
      this.tarefas = this.local.tarefas;
      lista = this.local.npcs.map((n) => ({ id: String(n.id), nome: n.nome, seed: n.seed, tipo: n.tipo, x: n.x, z: n.z, yaw: n.yaw, estado: n.estado, fala: n.fala }));
    } else if (this.rede?.pronto) {
      const tj = this.rede.tarefas;
      if (tj !== this.tarefasJson) {
        this.tarefasJson = tj;
        try {
          this.tarefas = JSON.parse(tj) as Tarefa[];
        } catch {
          this.tarefas = [];
        }
      }
      this.rede.npcs?.forEach((n, id) => lista.push({ id, nome: n.nome, seed: n.seed, tipo: n.tipo, x: n.x, z: n.z, yaw: n.yaw, estado: n.estado, fala: n.fala }));
    }
    this.npcs.sincronizar(lista);
    this.npcs.update(dt, cam.position);
    for (const f of this.npcs.falas.splice(0)) this.avisos.falar(`npc:${f.id}`, f.texto);

    // fardas e carrinhos de todo mundo
    const meu = this.meuPerfil();
    const todos: PessoaTrab[] = [{ ...eu, id: this.meuId, emprego: meu.emprego === 'aviaozinho' ? '' : (meu.emprego ?? ''), licenca: meu.licencaAte > this.agora() }, ...outros];
    const comCarrinho = new Set<string>();
    for (const p of todos) {
      if ((this.fardas.get(p.char) ?? '') !== p.emprego) {
        vestirFarda(p.char, (p.emprego || null) as EmpregoId | null);
        this.fardas.set(p.char, p.emprego);
      }
      if (p.emprego === 'ambulante') {
        comCarrinho.add(p.id);
        let c = this.carrinhos.get(p.id);
        if (!c) {
          c = criarCarrinho();
          c.add(placaLicenca());
          this.scene.add(c);
          this.carrinhos.set(p.id, c);
          c.position.set(p.pos.x + Math.sin(p.yaw) * 1.05, p.pos.y, p.pos.z + Math.cos(p.yaw) * 1.05);
        }
        const alvo = new THREE.Vector3(p.pos.x + Math.sin(p.yaw) * 1.05, p.pos.y, p.pos.z + Math.cos(p.yaw) * 1.05);
        c.position.lerp(alvo, Math.min(1, dt * 10));
        c.rotation.y = p.yaw - Math.PI / 2;
        c.getObjectByName('licenca')!.visible = p.licenca;
      }
    }
    for (const [id, c] of this.carrinhos)
      if (!comCarrinho.has(id)) {
        this.scene.remove(c);
        this.carrinhos.delete(id);
      }

    // lanterna da guarda à noite
    const ponta = meu.emprego === 'gcm' && noite ? pontaLanterna(eu.char, new THREE.Vector3()) : null;
    this.lanterna.intensity = ponta ? 18 : 0;
    if (ponta) {
      this.lanterna.position.copy(ponta);
      this.lanterna.target.position.set(eu.pos.x + Math.sin(eu.yaw) * 5, eu.pos.y, eu.pos.z + Math.cos(eu.yaw) * 5);
    }

    this.marcar(meu.emprego, cam);
    this.atualizarMini(dt);
    this.atualizarHud(meu);
    if (this.painel.aberto && this.painel.dono.startsWith('trab:')) this.redesenharPainel();
  }

  /** "!" em cima das tarefas do meu emprego (e da minha mesa, se pedi algo). */
  private marcar(emprego: string | null, cam: THREE.Camera): void {
    const ver = new Set<number>();
    for (const t of this.tarefas) {
      const meuPedido = t.jogador === this.meuId && t.tipo === 'servir';
      if (t.emprego !== emprego && !meuPedido) continue;
      if (t.tipo === 'entrega' && t.pega !== this.meuId) continue;
      if (t.jogador === this.meuId && !meuPedido) continue;
      ver.add(t.id);
      let s = this.marcadores.get(t.id);
      const icone = t.tipo === 'servir' ? (t.pega === this.meuId ? '🍺' : '❗') : t.tipo === 'confusao' ? '💢' : t.tipo === 'entrega' ? '📦' : t.tipo === 'denuncia' ? '🚨' : '💤';
      if (!s) {
        s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.icone(icone), depthTest: false, transparent: true }));
        s.renderOrder = 10;
        this.scene.add(s);
        this.marcadores.set(t.id, s);
      }
      (s.material as THREE.SpriteMaterial).map = this.icone(icone);
      const alvo = this.posTarefa(t);
      s.position.set(alvo.x, alvo.y + 2.35 + Math.sin(this.t * 3 + t.id) * 0.08, alvo.z);
      const d = cam.position.distanceTo(s.position);
      s.scale.setScalar(THREE.MathUtils.clamp(d * 0.035, 0.45, 2.2));
    }
    for (const [id, s] of this.marcadores)
      if (!ver.has(id)) {
        this.scene.remove(s);
        this.marcadores.delete(id);
      }
  }

  private icone(txt: string): THREE.Texture {
    let t = this.texMarcador.get(txt);
    if (!t) {
      const c = document.createElement('canvas');
      c.width = c.height = 96;
      const g = c.getContext('2d')!;
      g.fillStyle = '#ffcf4a';
      g.beginPath();
      g.arc(48, 48, 40, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#1b1b1b';
      g.lineWidth = 6;
      g.stroke();
      g.font = '52px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(txt, 48, 52);
      t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      this.texMarcador.set(txt, t);
    }
    return t;
  }

  private posTarefa(t: Tarefa): THREE.Vector3 {
    if (t.jogador) {
      const p = t.jogador === this.meuId ? this.eu : this.outros.find((o) => o.id === t.jogador);
      if (p) return p.pos.clone();
    }
    const n = t.npcs.length ? this.npcs.posicao(String(t.npcs[0])) : null;
    if (n && t.tipo !== 'confusao') return n.clone();
    return new THREE.Vector3(t.x, n?.y ?? 0.15, t.z);
  }

  // ───────────── T: a ação do trabalho ─────────────

  private pontoPerto(x: number, z: number): EmpregoId | null {
    return IDS_EMPREGOS.find((e) => Math.hypot(x - EMPREGOS[e].ponto.x, z - EMPREGOS[e].ponto.z) <= EMPREGOS[e].ponto.raio + RAIO_PAINEL) ?? null;
  }

  private ambulantePerto(x: number, z: number): PessoaTrab | null {
    let melhor: PessoaTrab | null = null;
    let md = ALCANCE_TRABALHO + 0.5;
    for (const o of this.outros) {
      if (o.emprego !== 'ambulante') continue;
      const d = Math.hypot(o.pos.x - x, o.pos.z - z);
      if (d < md) {
        md = d;
        melhor = o;
      }
    }
    return melhor;
  }

  private garcomDeServico(): boolean {
    return this.outros.some((o) => o.emprego === 'garcom');
  }

  private tarefaPerto(tipo: Tarefa['tipo'], raio: number): Tarefa | null {
    if (!this.eu) return null;
    let melhor: Tarefa | null = null;
    let md = raio;
    for (const t of this.tarefas) {
      if (t.tipo !== tipo || t.jogador === this.meuId) continue;
      const p = this.posTarefa(t);
      const d = Math.hypot(p.x - this.eu.pos.x, p.z - this.eu.pos.z);
      if (d < md) {
        md = d;
        melhor = t;
      }
    }
    return melhor;
  }

  /** Freguês NPC esperando no meu carrinho. */
  private freguesMeu(): { id: number; nome: string; quer: string } | null {
    if (!this.eu) return null;
    const lista: { id: number; nome: string; quer: string; x: number; z: number }[] = [];
    if (this.local) for (const n of this.local.npcs) if (n.estado === 'comprando' && n.vendedor === ID_LOCAL) lista.push(n);
    this.rede?.npcs?.forEach((n, id) => {
      if (n.estado === 'comprando' && n.vendedor === this.meuId) lista.push({ id: Number(id), nome: n.nome, quer: n.quer, x: n.x, z: n.z });
    });
    const e = this.eu;
    return lista.filter((n) => Math.hypot(n.x - e.pos.x, n.z - e.pos.z) < ALCANCE_TRABALHO + 0.6).sort((a, b) => Math.hypot(a.x - e.pos.x, a.z - e.pos.z) - Math.hypot(b.x - e.pos.x, b.z - e.pos.z))[0] ?? null;
  }

  /** O que o T faria aqui (para a dica e para agir). */
  private oQueFazer(): { dica: string; fazer: () => void } | null {
    const eu = this.eu;
    if (!eu || this.mini || eu.apagado || this.detidoSeg() > 0) return null;
    const { x, z } = eu.pos;
    const p = this.meuPerfil();
    const e = p.emprego as EmpregoId | null;
    const ponto = this.pontoPerto(x, z);
    if (ponto) return { dica: `T · ${EMPREGOS[ponto].ponto.nome}`, fazer: () => this.abrirPainel('trab:ponto') };
    if (e === 'garcom') {
      if (p.bandeja) {
        const tf = this.tarefas.find((t) => t.id === p.bandeja!.tarefa);
        return { dica: `T · entregar ${DEF_CONSUMIVEIS[p.bandeja.item as Consumivel]?.nome.toLowerCase() ?? ''} para ${tf?.cliente ?? 'o cliente'}`, fazer: () => this.enviar({ acao: 'entregar' }) };
      }
      if (lojaPerto(x, z) === 'bar') {
        const n = this.tarefas.filter((t) => t.tipo === 'servir' && !t.pega).length;
        if (n) return { dica: `T · tirar o pedido (${n} na fila)`, fazer: () => this.enviar({ acao: 'pegar' }) };
      }
    }
    if (e === 'gcm') {
      const conf = this.tarefaPerto('confusao', 2.6);
      if (conf) return { dica: `T · acalmar ${conf.cliente}`, fazer: () => this.enviar({ acao: 'acalmar' }) };
      const dorm = this.tarefaPerto('acordar', ALCANCE_TRABALHO + 0.4);
      if (dorm) return { dica: `T · acordar ${dorm.cliente}`, fazer: () => this.enviar({ acao: 'acordar' }) };
      const amb = this.ambulantePerto(x, z);
      if (amb) return { dica: `T · conferir a licença de ${amb.nome}`, fazer: () => this.enviar({ acao: 'fiscalizar', alvo: amb.id }) };
    }
    if (e === 'aviaozinho' && (p.carga ?? 0) > 0) {
      const tf = this.tarefas.find((t) => t.tipo === 'entrega' && t.pega === this.meuId);
      const n = tf && this.npcs.posicao(String(tf.npcs[0]));
      if (tf && n && Math.hypot(n.x - x, n.z - z) < ALCANCE_TRABALHO + 0.3) return { dica: `T · passar a encomenda para ${tf.cliente}`, fazer: () => this.enviar({ acao: 'entregar' }) };
    }
    if (e === 'gcm') {
      // abordagem: qualquer um por perto (o aviãozinho anda à paisana)
      let alvo: PessoaTrab | null = null;
      let md = ALCANCE_TRABALHO + 0.3;
      for (const o of this.outros) {
        const d = Math.hypot(o.pos.x - x, o.pos.z - z);
        if (d < md && !o.detido && !o.apagado) {
          md = d;
          alvo = o;
        }
      }
      if (alvo) {
        const a = alvo;
        return { dica: `T · abordar ${a.nome}`, fazer: () => this.enviar({ acao: 'abordar', alvo: a.id }) };
      }
    }
    if (e === 'ambulante') {
      const f = this.freguesMeu();
      if (f) return { dica: `T · atender ${f.nome}`, fazer: () => this.abrirPainel(`trab:vender:${f.id}`) };
    }
    const amb = this.ambulantePerto(x, z);
    if (amb) return { dica: `T · comprar no carrinho de ${amb.nome}`, fazer: () => this.abrirPainel(`trab:carrinho:${amb.id}`) };
    if (e !== 'garcom' && noBar(x, z) && this.garcomDeServico() && lojaPerto(x, z) !== 'bar') return { dica: 'T · chamar o garçom', fazer: () => this.abrirPainel('trab:pedir') };
    return null;
  }

  dica(): string | null {
    this.dicaAtual = this.oQueFazer()?.dica ?? null;
    return this.dicaAtual;
  }

  acaoT(): void {
    const o = this.oQueFazer();
    if (o) return o.fazer();
    const e = this.emprego;
    if (e === 'garcom') this.avisos.toast(this.tarefas.some((t) => t.tipo === 'servir') ? 'Os pedidos saem do balcão do bar (T lá).' : 'Sem pedidos agora. Os fregueses chamam pelo rádio.');
    else if (e === 'gcm') this.avisos.toast('Nada aqui. Fique de olho no rádio 📻.');
    else if (e === 'ambulante') this.avisos.toast('Os fregueses vêm até o carrinho. Fique onde passa gente (praça, calçadas).');
    else if (e === 'aviaozinho') this.avisos.toast((this.meuPerfil().carga ?? 0) > 0 ? 'Siga o 📦: tem cliente esperando. Cuidado com a Guarda!' : 'Bolso vazio: pegue a encomenda no orelhão do beco (T lá).');
    else this.avisos.toast('T: trabalho. Bata o ponto no bar (garçom), na Base da Guarda ou no depósito de carrinhos da praça.');
  }

  // ───────────── painéis ─────────────

  private abrirPainel(dono: string): void {
    this.painel.abrir(dono, this.htmlPainel(dono));
  }

  private redesenharPainel(): void {
    const d = this.painel.dono;
    // longe: fecha
    const eu = this.eu;
    if (!eu) return;
    const [, tipo, arg] = d.split(':');
    const longe =
      (tipo === 'ponto' && !this.pontoPerto(eu.pos.x, eu.pos.z)) ||
      (tipo === 'carrinho' && !this.outros.some((o) => o.id === arg && o.emprego === 'ambulante' && Math.hypot(o.pos.x - eu.pos.x, o.pos.z - eu.pos.z) < ALCANCE_TRABALHO + 1)) ||
      (tipo === 'vender' && !this.freguesMeu()) ||
      (tipo === 'pedir' && !noBar(eu.pos.x, eu.pos.z));
    if (longe) return this.painel.fechar();
    this.painel.mostrar(this.htmlPainel(d));
  }

  private htmlPainel(dono: string): string {
    const [, tipo, arg] = dono.split(':');
    const p = this.meuPerfil();
    const carteira = `<div class="loja-carteira">Carteira: <b>${formatarDinheiro(this.carteira())}</b></div>`;
    const msg = '<div class="loja-msg"></div>';
    if (tipo === 'ponto') {
      const e = this.pontoPerto(this.eu!.pos.x, this.eu!.pos.z)!;
      const def = EMPREGOS[e];
      const xp = p.xp[e] ?? 0;
      const prox = xpProximo(xp);
      const deServico = p.emprego === e;
      const outro = p.emprego && !deServico ? EMPREGOS[p.emprego as EmpregoId].nome : '';
      const bloq = e === 'ambulante' && p.bloqueadoAte > this.agora() ? Math.ceil((p.bloqueadoAte - this.agora()) / 1000) : 0;
      let botoes = deServico
        ? `<button data-acao="ponto" data-tecla="1">1 · Sair do serviço (hoje: ${formatarDinheiro(p.ganho)})</button>`
        : outro
          ? `<p class="trab-obs">Você está de serviço como ${esc(outro)}. Saia de lá primeiro.</p>`
          : `<button data-acao="ponto:${e}" data-tecla="1" ${bloq ? 'disabled' : ''}>1 · Bater o ponto${bloq ? ` (carrinho volta em ${bloq}s)` : ''}</button>`;
      if (e === 'aviaozinho' && deServico) {
        const c = p.carga ?? 0;
        botoes += `<button data-acao="encomenda" data-tecla="2" ${c ? 'disabled' : ''}>2 · Pegar a encomenda${c ? ` (ainda tem ${c} no bolso)` : ''}</button>`;
        if (p.passagens) botoes += `<p class="trab-obs">Passagens pelo xadrez hoje: ${p.passagens}</p>`;
      }
      if (e === 'gcm') {
        const lic = p.licencaAte > this.agora();
        botoes += `<button data-acao="licenca" data-tecla="2" ${lic ? 'disabled' : ''}>2 · Licença de ambulante · ${formatarDinheiro(PRECO_LICENCA)}${lic ? ` (vale até ${new Date(p.licencaAte - this.desvioRelogio).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })})` : ''}</button>`;
      }
      return `<h2>${def.icone} ${esc(def.nome)}</h2><p class="loja-sub">${esc(def.resumo)}</p>
        <div class="trab-nivel">Nível <b>${prox.nivel}</b> · ${xp} XP <span class="trab-barra"><i style="width:${Math.round(((prox.total - prox.falta) / prox.total) * 100)}%"></i></span></div>
        <div class="loja-itens trab-botoes">${botoes}</div>${carteira}${msg}`;
    }
    if (tipo === 'vender') {
      const f = this.freguesMeu();
      const bot = PRODUTOS.map((pr, i) => `<button data-acao="vender:${arg}:${pr.id}" data-tecla="${i + 1}">${i + 1} · ${DEF_CONSUMIVEIS[pr.id].icone} ${DEF_CONSUMIVEIS[pr.id].nome} · ${formatarDinheiro(pr.preco)}</button>`).join('');
      return `<h2>🌽 Carrinho</h2><p class="loja-sub">${esc(f?.nome ?? 'Freguês')} quer comprar. Escute o pedido (balão) e entregue o certo!</p><div class="loja-itens trab-botoes">${bot}</div>${msg}`;
    }
    if (tipo === 'carrinho') {
      const dono = this.outros.find((o) => o.id === arg);
      const bot = PRODUTOS.map((pr, i) => `<button data-acao="comprar:${arg}:${pr.id}" data-tecla="${i + 1}">${i + 1} · ${DEF_CONSUMIVEIS[pr.id].icone} ${DEF_CONSUMIVEIS[pr.id].nome} · ${formatarDinheiro(pr.preco)}</button>`).join('');
      return `<h2>🌽 Carrinho de ${esc(dono?.nome ?? '')}</h2><p class="loja-sub">${dono?.licenca ? 'Licença em dia ✓' : 'Sem licença à vista…'}</p><div class="loja-itens trab-botoes">${bot}</div>${carteira}${msg}`;
    }
    if (tipo === 'pedir') {
      const bot = PEDIDOS_GARCOM.map((it, i) => {
        const preco = LOJAS.bar.itens.find((x) => x.id === it)?.preco ?? 0;
        return `<button data-acao="pedir:${it}" data-tecla="${i + 1}">${i + 1} · ${DEF_CONSUMIVEIS[it].icone} ${DEF_CONSUMIVEIS[it].nome} · ${formatarDinheiro(preco)}</button>`;
      }).join('');
      return `<h2>🍺 Chamar o garçom</h2><p class="loja-sub">Paga agora, ele traz na mesa. Se não trouxer a tempo, o dinheiro volta.</p><div class="loja-itens trab-botoes">${bot}</div>${carteira}<small class="loja-aviso">Beba com moderação. Se beber, não dirija.</small>${msg}`;
    }
    return '';
  }

  carteiraAtual: () => number = () => 0;
  private carteira(): number {
    return this.carteiraAtual();
  }

  private aoPainel(a: string): void {
    const [acao, x, y] = a.split(':');
    if (acao === 'ponto') this.enviar(x ? { acao: 'ponto', emprego: x } : { acao: 'ponto' });
    else if (acao === 'licenca') this.enviar({ acao: 'licenca' });
    else if (acao === 'encomenda') {
      this.enviar({ acao: 'encomenda' });
      return this.painel.fechar();
    }
    else if (acao === 'vender') {
      this.enviar({ acao: 'vender', npc: Number(x), produto: y });
      return void setTimeout(() => this.painel.dono.startsWith('trab:vender') && !this.freguesMeu() && this.painel.fechar(), 150);
    } else if (acao === 'comprar') this.enviar({ acao: 'comprar', vendedor: x, produto: y });
    else if (acao === 'pedir') {
      this.enviar({ acao: 'pedir', item: x });
      return this.painel.fechar();
    }
  }

  // ───────────── minijogos ─────────────

  private abrirMini(tipo: 'copo' | 'acalmar', seq: string[], item: string): void {
    if (this.painel.aberto) this.painel.fechar();
    if (document.pointerLockElement) document.exitPointerLock();
    this.ultimoMini = performance.now();
    this.mini = tipo === 'copo' ? { tipo, nivel: 0, enchendo: false, inicio: performance.now(), item } : { tipo, seq, i: 0, erros: 0, inicio: performance.now(), fim: 0 };
    this.miniEl.classList.remove('escondido');
    this.miniEl.dataset.tipo = tipo;
    this.miniEl.innerHTML =
      tipo === 'copo'
        ? `<h3>Tirando ${esc(DEF_CONSUMIVEIS[item as Consumivel]?.nome.toLowerCase() ?? 'a bebida')}</h3>
           <div class="copo"><div class="copo-liq"></div><div class="copo-espuma"></div><div class="copo-alvo" style="bottom:${COPO.alvo * 100}%"></div></div>
           <p>Segure <kbd>ESPAÇO</kbd> (ou o mouse) e solte na linha. Transbordou, perdeu a gorjeta!</p>`
        : `<h3>Bora conversar, gente boa…</h3><div class="acalmar-seq">${seq.map((k) => `<kbd>${k}</kbd>`).join('')}</div><p>Repita o "respira fundo": aperte as teclas na ordem.</p><div class="acalmar-barra"><i></i></div>`;
  }

  private atualizarMini(_dt: number): void {
    const m = this.mini;
    if (!m) return;
    // tempo real: o copo enche igual com qualquer FPS
    const agoraMs = performance.now();
    const dt = Math.min(0.25, (agoraMs - (this.ultimoMini || agoraMs)) / 1000);
    this.ultimoMini = agoraMs;
    if (m.tipo === 'copo') {
      if (m.enchendo) m.nivel += dt * (m.nivel < 0.7 ? 0.55 : 0.32);
      const liq = this.miniEl.querySelector<HTMLElement>('.copo-liq');
      const esp = this.miniEl.querySelector<HTMLElement>('.copo-espuma');
      const n = Math.min(1.05, m.nivel);
      const cor = m.item === 'cerveja' ? '#f2b705' : m.item === 'refri' ? '#3b1f0e' : m.item === 'cachaca' ? '#f7e3a1' : '#bfe3ff';
      if (liq) {
        liq.style.height = `${Math.min(100, n * 92)}%`;
        liq.style.background = cor;
      }
      if (esp) {
        esp.style.bottom = `${Math.min(100, n * 92)}%`;
        esp.style.height = m.item === 'cerveja' ? `${Math.min(12, n * 12)}%` : '0';
      }
      if (m.nivel > 1.05) this.fecharCopo();
      return;
    }
    // acalmar: barra de paciência (10 s)
    const pac = 1 - (performance.now() - m.inicio) / 10000;
    const barra = this.miniEl.querySelector<HTMLElement>('.acalmar-barra i');
    if (barra) barra.style.width = `${Math.max(0, pac * 100)}%`;
    if (pac <= 0 && !m.fim) this.fecharAcalmar(0.1);
  }

  private fecharCopo(): void {
    const m = this.mini;
    if (m?.tipo !== 'copo') return;
    const q = qualidadeCopo(m.nivel);
    const espera = Math.max(0, MINIJOGO_MIN_MS.copo + 60 - (performance.now() - m.inicio));
    this.mini = null;
    this.miniEl.classList.add('escondido');
    tocar(q > 0.5 ? 'gole' : 'erro', 0.5);
    setTimeout(() => this.enviar({ acao: 'mini', qualidade: q }), espera);
  }

  private teclaAcalmar(k: string): void {
    const m = this.mini;
    if (m?.tipo !== 'acalmar' || m.fim) return;
    const kbds = this.miniEl.querySelectorAll('.acalmar-seq kbd');
    if (k === m.seq[m.i]) {
      kbds[m.i]?.classList.add('ok');
      m.i++;
      tocar('acerto', 0.3);
      if (m.i >= m.seq.length) {
        const tempo = (performance.now() - m.inicio) / 1000;
        this.fecharAcalmar(Math.max(0.2, 1 - m.erros * 0.18 - Math.max(0, tempo - 4) * 0.06));
      }
    } else {
      m.erros++;
      kbds[m.i]?.classList.add('erro');
      setTimeout(() => kbds[m.i]?.classList.remove('erro'), 250);
      tocar('erro', 0.3);
    }
  }

  private fecharAcalmar(q: number): void {
    const m = this.mini;
    if (m?.tipo !== 'acalmar') return;
    m.fim = performance.now();
    const espera = Math.max(0, MINIJOGO_MIN_MS.acalmar + 60 - (m.fim - m.inicio));
    this.mini = null;
    this.miniEl.classList.add('escondido');
    tocar('apito', 0.5);
    setTimeout(() => this.enviar({ acao: 'mini', qualidade: q }), espera);
  }

  /** Sai do minijogo (caiu, apagou…). */
  cancelarMini(): void {
    if (!this.mini) return;
    if (this.mini.tipo === 'copo') this.fecharCopo();
    else this.fecharAcalmar(0);
  }

  // ───────────── HUD ─────────────

  private atualizarHud(p: TrabPerfilRede): void {
    const e = p.emprego as EmpregoId | null;
    this.hudEl.classList.toggle('escondido', !e);
    if (!e) return;
    const def = EMPREGOS[e];
    const xp = p.xp[e] ?? 0;
    const prox = xpProximo(xp);
    const minhas = this.tarefas.filter((t) => t.emprego === e).length;
    let linha = '';
    if (e === 'garcom') linha = p.bandeja ? `Na bandeja: ${DEF_CONSUMIVEIS[p.bandeja.item as Consumivel]?.icone ?? ''} ${esc(this.tarefas.find((t) => t.id === p.bandeja!.tarefa)?.cliente ?? '')}` : `Pedidos na fila: ${minhas}`;
    else if (e === 'gcm') linha = `Chamados: ${minhas}`;
    else if (e === 'aviaozinho') linha = `Encomendas no bolso: ${p.carga ?? 0} 📦 · à paisana`;
    else linha = p.licencaAte > this.agora() ? 'Licença em dia ✓' : `Sem licença${p.advertencias ? ` · ${p.advertencias} advertência` : ''}`;
    const html = `<b>${def.icone} ${esc(def.nome)}</b> · nível ${prox.nivel}
      <span class="trab-barra"><i style="width:${Math.round(((prox.total - prox.falta) / prox.total) * 100)}%"></i></span>
      <div>${linha}</div><div>Hoje: <b>${formatarDinheiro(p.ganho)}</b></div>`;
    if (this.hudEl.innerHTML !== html) this.hudEl.innerHTML = html;
  }
}
