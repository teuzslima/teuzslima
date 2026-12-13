import * as THREE from 'three';
import {
  CONSUMIVEIS,
  XADREZ,
  CALCADA_ALTURA as ALTURA_CALCADA,
  mesaPerto,
  noBar,
  DEF_CONSUMIVEIS,
  PHYSICS_STEP,
  PROPS,
  SALA,
  SPAWN_PADRAO,
  aparenciaAleatoria,
  ehConsumivel,
  enrolarLingua,
  fase,
  fatorCorridaRessaca,
  formatarDinheiro,
  horaDoJogo,
  intensidade,
  lerComandoPix,
  lojaPerto,
  sanitizarChat,
  sanitizarNome,
  validarAparencia,
  type Aparencia,
  type Bolsa,
  type EventoEmb,
} from '@boteco/shared';
import { Renderer } from '../render/Renderer';
import { Sky } from '../render/Sky';
import { Physics } from '../physics/Physics';
import { AssetRegistry } from '../assets/AssetRegistry';
import { Bairro } from '../world/Bairro';
import { Props } from '../world/Props';
import { Player } from '../entities/Player';
import { RemotePlayer } from '../entities/RemotePlayer';
import { ThirdPersonCamera } from '../gameplay/ThirdPersonCamera';
import { Hud } from '../ui/Hud';
import { Social } from '../ui/Social';
import { Loja } from '../ui/Loja';
import { Input } from './Input';
import { Fumaca } from '../render/Fumaca';
import { Enrolar } from '../gameplay/Enrolar';
import { Rede, salaDaUrl } from '../net/Rede';
import { tocar } from '../audio/Sfx';
import { EconomiaLocal, EconomiaRede, type Economia } from '../gameplay/Economia';
import { Painel } from '../ui/Painel';
import { Sinuca } from '../gameplay/Sinuca';
import { TvJukebox } from '../gameplay/TvJukebox';
import { JogosMesa } from '../gameplay/JogosMesa';
import { Trabalho, type PessoaTrab } from '../gameplay/Trabalho';

/** Minutos de jogo por segundo real (sozinho; com sala, o relógio é o do servidor). */
const RELOGIO_VELOCIDADE = 0.5;
/** Força do empurrão de outro jogador (impulso no ragdoll). */
const FORCA_EMPURRAO = 110;
const ID_LOCAL = '__eu__';

function carregarPerfil(): { nome: string; aparencia: Aparencia } {
  let aparencia: Aparencia | null = null;
  try {
    aparencia = validarAparencia(JSON.parse(localStorage.getItem('boteco.aparencia') ?? 'null'));
  } catch {
    /* perfil corrompido: sorteia outro */
  }
  if (!aparencia) {
    aparencia = aparenciaAleatoria();
    localStorage.setItem('boteco.aparencia', JSON.stringify(aparencia));
  }
  const salvo = localStorage.getItem('boteco.nome');
  const nome = salvo ? sanitizarNome(salvo) : `Visitante ${Math.floor(Math.random() * 90) + 10}`;
  return { nome, aparencia };
}

export class Game {
  readonly renderer: Renderer;
  readonly fisica = new Physics();
  readonly input: Input;
  readonly hud: Hud;
  readonly social: Social;
  private sky: Sky;
  private bairro!: Bairro;
  props!: Props;
  player!: Player;
  cam!: ThirdPersonCamera;
  private assets = new AssetRegistry();
  private fumaca!: Fumaca;
  private enrolar!: Enrolar;
  private loja!: Loja;
  // M4
  private painel!: Painel;
  private sinuca!: Sinuca;
  private tvj!: TvJukebox;
  /** Truco, dominó e damas. */
  private jogos!: JogosMesa;
  /** M5: empregos e NPCs. */
  private trabalho!: Trabalho;
  private estavaPreso = false;
  /** Carteira, bolsa e corpo (offline aqui mesmo; online, espelho do servidor). */
  private economia!: Economia;
  private perfilPendente: { carteira: number; bolsa: Bolsa } | null = null;
  /** Item de comer/beber na mão ('' = mão livre). */
  private itemMao = '';
  private pocas: { m: THREE.Mesh; t: number }[] = [];
  private roncoT = 0;
  private solucoT = 8;
  private jogoAntes = false;
  private faseAntes = 'sobrio';
  private acumulador = 0;
  private tempo = 0;
  private relogio = 19 * 60 + 40;
  private ultimo = performance.now();
  private foco = new THREE.Vector3();

  // multiplayer
  rede: Rede | null = null;
  readonly remotos = new Map<string, RemotePlayer>();
  private sala = salaDaUrl();
  private perfil = carregarPerfil();
  private conectando = false;
  private tentouConectar = false;
  private envioT = 0;
  private posicionadoNaSala = false;
  private _v = new THREE.Vector3();

  constructor(private container: HTMLElement) {
    this.renderer = new Renderer(container);
    this.input = new Input(this.renderer.canvas);
    this.hud = new Hud(container);
    this.social = new Social(container);
    this.sky = new Sky(this.renderer.scene);
  }

  async iniciar(): Promise<void> {
    await this.assets.carregarManifesto();
    const scene = this.renderer.scene;
    this.bairro = new Bairro(this.fisica, scene, this.assets);
    this.props = new Props(this.fisica, scene, this.assets, () => this.foco);
    this.props.criarTodos(PROPS);
    this.fumaca = new Fumaca(scene);
    this.enrolar = new Enrolar(this.container);
    this.loja = new Loja(this.container);
    this.loja.aoComprar = (loja, item, naConta) => this.economia.comprar(loja, item, naConta, horaDoJogo(this.relogio));
    this.loja.aoCascos = () => this.economia.cascos();
    this.loja.aoRachar = () => this.economia.rachar();
    this.loja.aoFechar = () => this.renderer.canvas.requestPointerLock?.();
    this.painel = new Painel(this.container);
    this.painel.aoFechar = () => this.renderer.canvas.requestPointerLock?.();
    this.sinuca = new Sinuca(scene, ALTURA_CALCADA + 0.85, this.painel, {
      toast: (m) => this.hud.toast(m),
      som: (tipo, f, pos) => {
        const d = this.renderer.camera.position.distanceTo(pos);
        tocar(tipo, Math.min(1, 0.25 + f) * Math.max(0, 1 - d / 22));
      },
    });
    this.sinuca.carteiraAtual = () => this.economia.perfil.carteira;
    this.tvj = new TvJukebox(this.bairro.tela, ALTURA_CALCADA, this.painel);
    this.tvj.carteiraAtual = () => this.economia.perfil.carteira;
    this.tvj.aoResposta = (ok, msg) => this.resposta(ok, msg);
    if (this.tvj.tv) this.tvj.tv.aoGol = () => {
      const d = this.renderer.camera.position.distanceTo(this._v.set(24.6, 2.5, -15.5));
      if (d < 25) tocar('gol', 1 - d / 25);
    };
    this.jogos = new JogosMesa(scene, this.fisica, this.container, {
      toast: (m) => this.hud.toast(m),
      falar: (id, t) => this.social.falar(id, t),
      nome: () => this.perfil.nome,
    });
    this.player = new Player(
      this.fisica,
      scene,
      this.perfil.aparencia,
      SPAWN_PADRAO,
      {
        aoEmpurrar: (o, d) => this.empurrar(o, d),
        aviso: (m) => this.hud.toast(m),
        aoBrindar: () => this.rede?.brindar(),
      },
      this.fumaca,
      this.assets,
    );
    this.cam = new ThirdPersonCamera(this.renderer.camera, this.fisica);
    this.economia = this.economiaLocal();
    this.trabalho = new Trabalho(scene, this.container, this.painel, {
      toast: (m) => this.hud.toast(m),
      resposta: (ok, msg) => this.resposta(ok, msg),
      radio: (texto) => {
        this.social.sistema(texto);
        this.hud.toast(texto);
      },
      falar: (id, t) => this.social.falar(id, t),
    });
    this.trabalho.carteiraAtual = () => this.economia.perfil.carteira;
    this.trabalho.usarLocal(this.economia as EconomiaLocal, () => this.perfil.nome);
    this.player.fumante.aoAcender = () => this.economia.fumou();
    this.social.aoEnviar = (t) => this.enviarChat(t);

    // Tela de entrada: apelido + sala. Clicar fora do campo entra (e conecta na primeira vez).
    const campo = this.hud.campoNome;
    campo.value = this.perfil.nome;
    this.hud.infoSala(this.sala, 'aperte o botão para entrar');
    campo.addEventListener('keydown', (e) => {
      if (e.code === 'Enter') this.entrar();
    });
    this.hud.elementoEntrada.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      this.entrar();
    });

    // Assentar os props antes de começar
    for (let i = 0; i < 30; i++) this.fisica.step();
    this.ultimo = performance.now();
    this.renderer.gl.setAnimationLoop(() => this.quadro());
  }

  private entrar(): void {
    const nome = sanitizarNome(this.hud.campoNome.value);
    this.hud.campoNome.value = nome;
    localStorage.setItem('boteco.nome', nome);
    this.perfil.nome = nome;
    this.hud.campoNome.blur();
    this.renderer.canvas.requestPointerLock?.();
    if (!this.tentouConectar) void this.conectar();
  }

  private async conectar(): Promise<void> {
    if (this.conectando || this.rede) return;
    this.conectando = true;
    this.tentouConectar = true;
    this.hud.infoSala(this.sala, 'conectando…');
    try {
      this.rede = await Rede.conectar(this.sala, this.perfil.nome, this.perfil.aparencia, {
        chat: (de, nome, texto) => {
          const minha = de === this.rede?.meuId;
          this.social.mensagem(nome, texto, minha);
          this.social.falar(minha ? ID_LOCAL : de, texto);
          if (!minha) tocar('mensagem', 0.7);
        },
        empurrao: (_de, nome, dir) => {
          this.player.empurrado(new THREE.Vector3(dir[0], 0, dir[2]).multiplyScalar(FORCA_EMPURRAO));
          tocar('empurrao', 0.8);
          this.hud.toast(`${nome} te deu um empurrão!`);
        },
        timtim: (ids, p) => this.timtim(ids, p),
        aviso: (texto) => this.social.sistema(texto),
        caiu: () => this.desconectou(),
        perfil: (carteira, bolsa) => {
          if (this.economia instanceof EconomiaRede) this.economia.receberPerfil(carteira, bolsa);
          else this.perfilPendente = { carteira, bolsa };
        },
        resp: (ok, msg) => this.resposta(ok, msg),
        efeito: (tipo, id, de) => this.efeito(tipo, id, de),
        tacada: (t) => this.sinuca.receberTacada(t),
        mesaVisao: (m) => this.jogos.receberVisao(m),
        trabPerfil: (m) => this.trabalho.receberPerfil(m),
        radio: (_e, texto) => this.trabalho.ouvirRadio(texto),
        extrato: (linhas) => {
          this.social.sistema('Extrato (últimas):');
          for (const l of linhas.slice(0, 8)) this.social.sistema(`${l.valor >= 0 ? '+' : ''}${formatarDinheiro(l.valor)} · ${l.motivo}`);
        },
      });
      const eco = new EconomiaRede(this.rede, this.player.fumante.bolsa);
      if (this.perfilPendente) eco.receberPerfil(this.perfilPendente.carteira, this.perfilPendente.bolsa);
      this.perfilPendente = null;
      this.economia = eco;
      this.sinuca.trocouRede(this.rede);
      this.tvj.rede = this.rede;
      this.jogos.trocouRede(this.rede);
      this.trabalho.trocouRede(this.rede);
      this.rede.trabalho({ acao: 'perfil' });
      if (this.rede.visita) this.social.sistema('Você já está no bairro em outra aba: aqui entrou como visita (a carteira não é salva).');
      this.posicionadoNaSala = false;
      this.hud.infoSala(this.sala, 'conectado');
      this.social.sistema(`Você entrou na sala ${this.sala}. Mande o link para a turma!`);
    } catch (e) {
      console.warn('[rede] sem servidor:', e);
      this.hud.infoSala(this.sala, 'servidor offline · jogando sozinho');
      this.hud.toast('Servidor offline: jogando sozinho');
      this.social.sistema('Sem servidor de salas. Rode "npm run dev" na raiz para jogar com a turma.');
    } finally {
      this.conectando = false;
    }
  }

  private desconectou(): void {
    this.rede = null;
    for (const r of this.remotos.values()) r.destruir();
    this.remotos.clear();
    this.props.redeDesligada();
    this.economia = this.economiaLocal();
    this.sinuca.trocouRede(null);
    this.tvj.rede = null;
    this.jogos.trocouRede(null);
    this.trabalho.trocouRede(null);
    this.trabalho.usarLocal(this.economia as EconomiaLocal, () => this.perfil.nome);
    this.player.carona = null;
    this.player.carregando = false;
    this.social.sala(null);
    this.hud.toast('Caiu a conexão: jogando sozinho');
    this.social.sistema('Conexão perdida. Recarregue a página para voltar à sala.');
  }

  /** Empurrão local: props na frente e outros jogadores ao alcance. */
  private empurrar(origem: THREE.Vector3, dir: THREE.Vector3): void {
    this.props.empurrar(origem, dir);
    if (!this.rede) return;
    for (const r of this.remotos.values()) {
      if (r.caido) continue;
      const dx = r.posicao.x - origem.x;
      const dz = r.posicao.z - origem.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1.6 || Math.abs(r.posicao.y + 0.9 - origem.y) > 1.2) continue;
      if (dist > 0.05 && (dx * dir.x + dz * dir.z) / dist < 0.3) continue;
      this.rede.empurrar(r.id, [dir.x, 0, dir.z]);
    }
  }

  private enviarChat(texto: string): void {
    const t = sanitizarChat(texto);
    if (!t) return;
    // comandos
    if (/^\/pix\b/i.test(t)) {
      const c = lerComandoPix(t);
      if (!c) this.social.sistema('Use: /pix Nome 12,50  (dinheiro de mentirinha, só entre a turma da sala)');
      else this.economia.pix(c.nome, c.centavos);
      return;
    }
    if (/^\/extrato\b/i.test(t)) {
      if (this.rede) this.rede.pedirExtrato();
      else this.social.sistema('Extrato só com servidor.');
      return;
    }
    if (/^\/carteira\b/i.test(t)) {
      this.social.sistema(`Carteira: ${formatarDinheiro(this.economia.perfil.carteira)} · conta da mesa: ${formatarDinheiro(this.economia.conta)}`);
      return;
    }
    if (this.rede) this.rede.chat(t);
    else {
      const enrolado = enrolarLingua(t, this.economia.emb.teor);
      this.social.mensagem(this.perfil.nome, enrolado, true);
      this.social.falar(ID_LOCAL, enrolado);
    }
  }

  private economiaLocal(): Economia {
    return new EconomiaLocal(this.player.fumante.bolsa, { resposta: (ok, msg) => this.resposta(ok, msg) });
  }

  /** Resposta da loja/servidor: aparece na loja (se aberta) e num toast. */
  private resposta(ok: boolean, msg: string): void {
    if (!msg) return;
    if (this.painel.aberto) {
      this.painel.mensagem(ok, msg);
      tocar(ok ? 'acerto' : 'erro', 0.5);
    } else if (this.loja.aberta) {
      this.loja.mensagem(ok, msg);
      tocar(ok ? 'caixa' : 'erro', 0.6);
    } else {
      this.hud.toast(msg);
      tocar(ok ? 'acerto' : 'erro', 0.5);
    }
  }

  /** Onde está um jogador (eu ou outro), na altura do peito. */
  private posDe(id: string, out: THREE.Vector3): THREE.Vector3 | null {
    if (id === ID_LOCAL || id === this.rede?.meuId) return this.player.foco(out).add(new THREE.Vector3(0, -0.4, 0));
    const r = this.remotos.get(id);
    return r ? out.copy(r.posicao).add(new THREE.Vector3(0, 1.0, 0)) : null;
  }

  private nomeDe(id: string): string {
    if (id === ID_LOCAL || id === this.rede?.meuId) return this.perfil.nome;
    return this.remotos.get(id)?.nome ?? 'Alguém';
  }

  /** Efeitos de embriaguez e água (vêm do servidor, ou da economia local). */
  private efeito(tipo: string, id: string, de?: string): void {
    const eu = id === ID_LOCAL || id === this.rede?.meuId;
    const p = this.posDe(id, new THREE.Vector3());
    if (!p) return;
    const vol = Math.max(0.15, 1 - this.foco.distanceTo(p) / 25);
    if (tipo === 'vomito') {
      tocar('vomito', vol);
      this.poca(p);
      if (eu) this.hud.toast('Blérgh! O corpo tá pedindo água e cama.');
      else this.social.sistema(`${this.nomeDe(id)} passou mal. Bora levar uma água?`);
    } else if (tipo === 'apagou') {
      tocar('pancada', vol * 0.7);
      if (eu) {
        this.player.fumante.apagar();
      } else this.social.sistema(`${this.nomeDe(id)} apagou! Carregue (G) ou jogue água (V com água na mão).`);
    } else if (tipo === 'acordou') {
      if (eu) this.hud.toast('Acordou… que dor de cabeça. ESPAÇO para levantar.');
      else this.social.sistema(`${this.nomeDe(id)} acordou.`);
    } else if (tipo === 'agua') {
      tocar('agua', vol);
      this.respingo(p);
      if (eu) this.hud.toast(`${de ? this.nomeDe(de) : 'Alguém'} jogou água na sua cara!`);
    }
  }

  private eventosEmb(ev: EventoEmb[]): void {
    for (const e of ev) this.efeito(e === 'vomitou' ? 'vomito' : e, ID_LOCAL);
  }

  /** Poça cômica no chão (some sozinha). */
  private poca(p: THREE.Vector3): void {
    const hit = this.fisica.raycastWorld(p.x, p.y + 0.5, p.z, 0, -1, 0, 4);
    const y = hit !== null ? p.y + 0.5 - hit + 0.015 : 0.02;
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.32, 14), new THREE.MeshStandardMaterial({ color: '#b8c25a', roughness: 0.25, transparent: true, opacity: 0.85 }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(p.x + (Math.random() - 0.5) * 0.3, y, p.z + (Math.random() - 0.5) * 0.3);
    m.scale.setScalar(0.1);
    this.renderer.scene.add(m);
    this.pocas.push({ m, t: 0 });
    if (this.pocas.length > 12) this.tirarPoca(0);
  }

  private tirarPoca(i: number): void {
    const [{ m }] = this.pocas.splice(i, 1);
    this.renderer.scene.remove(m);
    m.geometry.dispose();
    (m.material as THREE.Material).dispose();
  }

  private respingo(p: THREE.Vector3): void {
    const cab = p.clone().add(new THREE.Vector3(0, 0.6, 0));
    for (let i = 0; i < 16; i++) {
      const v = new THREE.Vector3((Math.random() - 0.5) * 2.4, Math.random() * 1.6, (Math.random() - 0.5) * 2.4);
      this.fumaca.emitir(cab, v, { vida: 0.6 + Math.random() * 0.3, tam0: 0.05, tam1: 0.18, op: 0.7 });
    }
  }

  /** Itens de comer/beber que tem na bolsa (para o Q). */
  private consumiveisNaBolsa(): string[] {
    const b = this.player.fumante.bolsa;
    return CONSUMIVEIS.filter((c) => (b.itens[c] ?? 0) > 0);
  }

  private trocarItem(): void {
    const lista = this.consumiveisNaBolsa();
    if (lista.length === 0) {
      this.itemMao = '';
      this.hud.toast('Bolsa sem nada de comer/beber. Compre no bar ou no mercadinho.');
      return;
    }
    const i = lista.indexOf(this.itemMao);
    this.itemMao = i < 0 ? lista[0] : i + 1 < lista.length ? lista[i + 1] : '';
    if (this.itemMao) this.hud.toast(`Na mão: ${DEF_CONSUMIVEIS[this.itemMao as keyof typeof DEF_CONSUMIVEIS].nome}`);
    else this.hud.toast('Mão livre');
  }

  /** Amigo apagado (ou qualquer um, para a água) à frente e ao alcance. */
  private amigoPerto(soApagado: boolean): { id: string; nome: string } | null {
    const pes = this.player.posicaoPes();
    const f = this.player.frente();
    let melhor: { id: string; nome: string; d: number } | null = null;
    for (const r of this.remotos.values()) {
      if (soApagado && !r.apagado) continue;
      if (r.carregadoPor) continue;
      const dx = r.posicao.x - pes.x;
      const dz = r.posicao.z - pes.z;
      const d = Math.hypot(dx, dz);
      if (d > SALA.alcanceAjuda - 0.2) continue;
      // apagado no chão vale de qualquer lado; acordado só se estiver na frente
      if (!r.apagado && d > 0.1 && (dx * f.x + dz * f.z) / d < 0.4) continue;
      if (!melhor || d < melhor.d) melhor = { id: r.id, nome: r.nome, d };
    }
    return melhor;
  }

  private usarItem(): void {
    const item = this.itemMao;
    if (!item) {
      this.hud.toast('Mão vazia: aperte Q para pegar algo da bolsa.');
      return;
    }
    if (this.player.caido || this.player.bebendo || this.player.ocupado) return;
    if (item === 'agua' && this.rede) {
      // água: se tiver alguém apagado (ou bem na frente), vai na cara dele
      const alvo = this.amigoPerto(true) ?? this.amigoPerto(false);
      if (alvo) {
        this.economia.usar('agua', alvo.id);
        this.player.comecarBeber();
        return;
      }
    }
    if (!ehConsumivel(item) || !this.economia.usar(item)) {
      this.hud.toast('Acabou.');
      return;
    }
    this.player.comecarBeber();
    tocar(DEF_CONSUMIVEIS[item].tipo === 'comida' ? 'mastigar' : 'gole', 0.6);
  }

  /** G: loja no balcão, sinuca, jukebox, TV; senão carregar/largar amigo apagado. */
  private acaoG(): void {
    if (this.loja.aberta) return this.loja.fechar();
    if (this.painel.aberto) return this.painel.fechar();
    if (this.jogos.sentado) {
      this.jogos.levantar();
      this.renderer.canvas.requestPointerLock?.();
      return;
    }
    if (this.player.carregando) return this.economia.carregar('');
    // amigo apagado do lado tem prioridade sobre o balcão
    const amigo = this.rede && !this.player.caido ? this.amigoPerto(true) : null;
    if (amigo) return this.economia.carregar(amigo.id);
    const pes = this.player.posicaoPes();
    const loja = lojaPerto(pes.x, pes.z);
    if (loja && !this.player.caido && !this.enrolar.ativo) {
      this.loja.abrir(loja, this.estadoLoja());
      return;
    }
    if (this.player.caido || this.enrolar.ativo) return;
    if (this.jogos.acaoG(pes.x, pes.z)) return;
    if (this.sinuca.acaoG(pes.x, pes.z)) return;
    if (this.tvj.pertoJuke(pes.x, pes.z)) return this.tvj.abrirJuke();
    if (this.tvj.pertoTv(pes.x, pes.z)) return this.tvj.abrirTv();
    this.hud.toast('G: balcões, mesas de jogo, sinuca, jukebox e TV do bar, ou carregar amigo apagado.');
  }

  private estadoLoja() {
    return { carteira: this.economia.perfil.carteira, diaDeJogo: horaDoJogo(this.relogio), conta: this.economia.conta, bolsa: this.player.fumante.bolsa };
  }

  /** Ombros de quem carrega (para quem vai nas costas). */
  private ombros(id: string): { pos: THREE.Vector3; yaw: number } | null {
    if (id === this.rede?.meuId) {
      const yaw = this.player.yaw;
      return { pos: this.player.posicaoPes().clone().add(new THREE.Vector3(-Math.sin(yaw) * 0.12, 1.42, -Math.cos(yaw) * 0.12)), yaw };
    }
    const r = this.remotos.get(id);
    if (!r) return null;
    return { pos: r.posicao.clone().add(new THREE.Vector3(-Math.sin(r.yaw) * 0.12, 1.42, -Math.cos(r.yaw) * 0.12)), yaw: r.yaw };
  }

  /** Bebedeira, ressaca, apagão e carona: aplica no jogador, câmera, tela e HUD. */
  private atualizarCorpo(dt: number): void {
    const ev = this.economia.update(dt);
    // online, vômito/apagão/acordar chegam pela mensagem `efeito` (para todo mundo da sala)
    if (!this.economia.online) this.eventosEmb(ev);
    const emb = this.economia.emb;
    const beb = intensidade(emb);
    const f = fase(emb);
    this.player.bebado = beb;
    this.player.apagado = emb.apagado > 0;
    this.player.fatorRessaca = fatorCorridaRessaca(emb);
    this.cam.bebado = beb;
    this.renderer.efeitos(beb, Math.min(1, emb.ressaca), f === 'apagado' ? 0.82 : 0);
    this.hud.embriaguez(emb.teor, f, emb.ressaca);
    if (f !== this.faseAntes) {
      if (f === 'tonto' && this.faseAntes === 'alegre') this.hud.toast('Tá ficando tonto. Que tal um caldinho?');
      if (f === 'trebado') this.hud.toast('Trebado! Melhor parar e tomar uma água.');
      this.faseAntes = f;
    }
    if (f === 'apagado') {
      this.roncoT -= dt;
      if (this.roncoT <= 0) {
        this.roncoT = 3.2;
        tocar('ronco', 0.4);
      }
    } else if (emb.teor > 0.35) {
      this.solucoT -= dt;
      if (this.solucoT <= 0) {
        this.solucoT = 7 + Math.random() * 14;
        tocar('soluco', 0.6);
      }
    }

    // carona (online)
    const rede = this.rede;
    const meu = rede?.pronto ? rede.jogadores.get(rede.meuId) : undefined;
    this.player.carregando = !!meu?.carregando;
    this.player.carona = meu?.carregadoPor ? this.ombros(meu.carregadoPor) : null;

    // item na mão: se acabou, troca sozinho
    const b = this.player.fumante.bolsa;
    if (this.itemMao && (b.itens[this.itemMao] ?? 0) <= 0 && !this.player.bebendo) this.itemMao = this.consumiveisNaBolsa()[0] ?? '';
    this.player.itemMao = this.trabalho.bandeja || this.itemMao;

    // poças secando
    for (let i = this.pocas.length - 1; i >= 0; i--) {
      const p = this.pocas[i];
      p.t += dt;
      p.m.scale.setScalar(Math.min(1, 0.1 + p.t * 3));
      if (p.t > 25) (p.m.material as THREE.MeshStandardMaterial).opacity = Math.max(0, 0.85 * (1 - (p.t - 25) / 5));
      if (p.t > 30) this.tirarPoca(i);
    }

    // hora do jogo na TV do bar
    const jogo = horaDoJogo(this.relogio);
    this.hud.horaDoJogo = jogo;
    if (jogo && !this.jogoAntes) this.social.sistema('📺 Começou o jogo da Taça do Bairro na TV do bar! Cerveja e espetinho sobem 30%.');
    if (!jogo && this.jogoAntes) this.social.sistema('📺 Acabou o jogo. Preço normal no bar.');
    this.jogoAntes = jogo;
  }

  private timtim(ids: string[], p: [number, number, number]): void {
    const eu = this.rede?.meuId;
    const perto = this.foco.distanceTo(this._v.set(p[0], p[1], p[2]));
    tocar('timtim', Math.max(0.15, 1 - perto / 25));
    const el = document.createElement('div');
    el.className = 'timtim';
    el.textContent = eu && ids.includes(eu) ? 'Tim-tim! 🍻' : 'Tim-tim!';
    const v = this._v.set(p[0], p[1] + 0.6, p[2]).project(this.renderer.camera);
    if (v.z < 1) {
      el.style.transform = `translate(${((v.x * 0.5 + 0.5) * innerWidth).toFixed(0)}px, ${((-v.y * 0.5 + 0.5) * innerHeight).toFixed(0)}px) translate(-50%, -100%)`;
      this.container.appendChild(el);
      setTimeout(() => el.remove(), 1700);
    }
  }

  /** Lê o estado da sala: cria/atualiza/remove os outros jogadores e manda o meu movimento. */
  private sincronizarRede(dt: number): void {
    const rede = this.rede;
    if (!rede || !rede.pronto) return;
    const agora = performance.now();
    const eu = rede.meuId;

    // nasce no ponto que o servidor escolheu (espalhado para ninguém nascer dentro do outro)
    if (!this.posicionadoNaSala) {
      const meu = rede.jogadores.get(eu);
      if (!meu) return;
      this.player.teleportar({ x: meu.x, y: meu.y, z: meu.z });
      this.posicionadoNaSala = true;
    }

    const vistos = new Set<string>();
    rede.jogadores.forEach((j, id) => {
      if (id === eu) return;
      vistos.add(id);
      let r = this.remotos.get(id);
      if (!r) {
        r = new RemotePlayer(id, j, this.fisica, this.renderer.scene, this.fumaca);
        this.remotos.set(id, r);
      }
      r.receber(j, agora);
    });
    for (const [id, r] of this.remotos)
      if (!vistos.has(id)) {
        r.destruir();
        this.remotos.delete(id);
      }
    for (const r of this.remotos.values()) r.carona = r.carregadoPor ? this.ombros(r.carregadoPor) : null;
    for (const r of this.remotos.values()) r.update(dt, agora);
    this.social.sala(rede.sala, rede.jogadores.size);
    this.relogio = rede.relogio;

    this.envioT -= dt;
    if (this.envioT <= 0) {
      this.envioT = 1 / SALA.taxaMovimento;
      rede.mover(this.player.estadoRede());
    }
  }

  private quadro(): void {
    const agora = performance.now();
    const dt = Math.min(0.1, (agora - this.ultimo) / 1000);
    this.ultimo = agora;
    this.tempo += dt;
    this.relogio += dt * RELOGIO_VELOCIDADE;

    const input = this.input;
    input.atualizar();
    this.hud.emJogo = input.travado || input.usandoGamepad || this.social.digitando || this.loja.aberta || this.painel.aberto;
    if (this.social.digitando) input.limparAcoes();
    if (input.consumir('ajuda')) this.hud.alternarAjuda();
    if (input.consumir('fps')) this.hud.alternarFps();

    // Enrolar tabaco (minijogo): começa com R, lê o input antes do jogador
    if (input.consumir('enrolar')) {
      if (this.enrolar.ativo || this.player.caido) {
        /* ignora */
      } else {
        const erro = this.player.carona || this.player.apagado || this.player.carregando ? 'Agora não dá.' : this.enrolar.iniciar(this.player.fumante.bolsa);
        if (erro) this.hud.toast(erro);
        else this.economia.enrolarIni();
      }
    }
    if (this.enrolar.ativo) {
      const r = this.enrolar.update(dt, input);
      if (r) this.economia.enrolarFim(r.qualidade, r.qualidade === null && this.enrolar.devolveu);
      if (r && r.frase === 'Desistiu de enrolar.') this.hud.toast(r.frase);
      if (!this.enrolar.maosOcupadas && this.player.ocupado) input.limparAcoes();
    }
    this.player.ocupado = this.enrolar.maosOcupadas;
    this.player.seda = this.enrolar.seda;
    this.player.sedaTabaco = this.enrolar.nivelTabaco;
    // Balcões (G), item na mão (Q) e usar (V)
    const pes = this.player.posicaoPes();
    const livre = !this.player.caido && !this.enrolar.ativo && !this.player.carona;
    const perto = livre ? lojaPerto(pes.x, pes.z) : null;
    // na mira da sinuca, o G é dela (sai da mira)
    if (!this.sinuca.mirando && input.consumir('comprar') && !this.player.carona && !this.player.apagado) this.acaoG();
    if (this.loja.aberta && perto !== this.loja.loja) this.loja.fechar();
    if (this.loja.aberta) {
      input.limparAcoes();
      this.loja.atualizar(this.estadoLoja());
    }
    if (this.painel.aberto) {
      const d = this.painel.dono;
      const longe = d.startsWith('sinuca:') ? mesaPerto(pes.x, pes.z) !== d.slice(7) : d === 'juke' ? !this.tvj.pertoJuke(pes.x, pes.z) : d === 'tv' ? !noBar(pes.x, pes.z) : false;
      if (longe || this.player.caido || this.player.apagado) this.painel.fechar();
      else input.limparAcoes();
    }
    this.loja.perto = this.player.carregando ? null : perto;
    if (input.consumir('item') && livre) this.trocarItem();
    if (input.consumir('usar') && livre) this.usarItem();
    // M5: T faz o trabalho (ponto, pedido, entrega, ronda, carrinho)
    if (input.consumir('trabalhar') && livre && !this.jogos.sentado && !this.sinuca.mirando && !this.player.apagado && !this.loja.aberta) {
      if (this.painel.aberto && this.painel.dono.startsWith('trab:')) this.painel.fechar();
      else if (!this.painel.aberto) this.trabalho.acaoT();
    }
    if (this.player.caido || this.player.apagado) this.trabalho.cancelarMini();
    if (this.trabalho.minijogo) input.limparAcoes();
    // mesas de jogo: sentado, o teclado é das cartas (só o G levanta)
    if (this.jogos.sentado) input.limparAcoes();
    this.player.sentado = this.jogos.update(dt, this.rede?.meuId ?? '', this.player.caido);
    this.input.semTrava = this.jogos.sentado;
    this.player.pausado = this.social.digitando || this.loja.aberta || this.painel.aberto || this.sinuca.mirando || this.jogos.sentado || this.trabalho.minijogo;

    // Física em passo fixo
    this.acumulador += dt;
    let passos = 0;
    while (this.acumulador >= PHYSICS_STEP && passos < 5) {
      this.player.fixedUpdate(PHYSICS_STEP, input, this.cam.yawMovimento);
      this.fisica.step();
      this.props.fixedUpdate();
      this.acumulador -= PHYSICS_STEP;
      passos++;
    }
    if (passos === 5) this.acumulador = 0;

    this.atualizarCorpo(dt);
    this.player.update(dt, this.acumulador / PHYSICS_STEP);
    this.sincronizarRede(dt);
    this.props.update(dt);
    if (this.rede?.pronto) this.props.sincronizarRede(this.rede, dt);
    this.fumaca.update(dt);
    this.player.foco(this.foco);
    if (this.player.caido || this.player.apagado) this.sinuca.sairMira();
    const camSinuca = this.sinuca.update(dt, input, this.renderer.camera);
    if (!camSinuca && !this.jogos.camera(dt, this.renderer.camera)) this.cam.update(dt, input, this.foco);
    this.tvj.update(dt, this.renderer.camera, this.tempo);
    const eu: PessoaTrab = { id: '', nome: this.perfil.nome, char: this.player.char, pos: this.player.posicaoPes(), yaw: this.player.yaw, emprego: '', licenca: false, apagado: this.player.apagado };
    const outros: PessoaTrab[] = [...this.remotos.values()].map((r) => ({ id: r.id, nome: r.nome, char: r.char, pos: r.posicao, yaw: r.yaw, emprego: r.emprego, licenca: r.licenca, apagado: r.apagado, detido: r.detido }));
    const hora = ((this.relogio % 1440) + 1440) % 1440;
    this.trabalho.update(dt, eu, outros, this.renderer.camera, hora >= 18 * 60 || hora < 6 * 60);
    // xadrez: fica na gaiola até acabar o tempo; solto, sai pela porta
    const preso = this.trabalho.detidoSeg() > 0 || !!(this.rede?.pronto && this.rede.jogadores.get(this.rede.meuId)?.detido);
    const pp = this.player.posicaoPes();
    if (preso && Math.hypot(pp.x - XADREZ.x, pp.z - XADREZ.z) > 0.55 && !this.player.caido) this.player.teleportar({ x: XADREZ.x, y: 0.2, z: XADREZ.z });
    if (!preso && this.estavaPreso) this.player.teleportar({ x: XADREZ.saida.x, y: 0.2, z: XADREZ.saida.z });
    this.estavaPreso = preso;
    // na mira a câmera fica atrás da branca: o próprio boneco atrapalharia a vista
    this.player.char.grupo.visible = !this.sinuca.mirando && !this.jogos.sentado;
    this.bairro.update(dt, this.foco, this.tempo);
    this.sky.seguir(this.foco);

    // nomes e balões
    const cam = this.renderer.camera;
    this.social.inicioQuadro();
    for (const r of this.remotos.values()) this.social.etiqueta(r.id, r.apagado ? `${r.nome} 💤` : r.detido ? `${r.nome} 🚔` : r.nome, r.topo(this._v), cam, dt);
    this.jogos.fregueses((id, nome, topo) => this.social.etiqueta(id, nome, topo, cam, dt));
    this.trabalho.npcs.cada((id, nome, topo, estado) => this.social.etiqueta(`npc:${id}`, estado === 'dormindo' ? `${nome} 💤` : nome, topo, cam, dt));
    const topoEu = this.player.caido ? this.player.foco(this._v).add(new THREE.Vector3(0, 0.3, 0)) : this._v.copy(this.player.posicaoPes()).add(new THREE.Vector3(0, 2.0, 0));
    this.social.etiqueta(ID_LOCAL, this.perfil.nome, topoEu, cam, dt, true);
    this.social.fimQuadro();

    let dica: string | null = null;
    if (this.player.podeLevantar && !this.player.apagado) dica = input.usandoGamepad ? 'Aperte A para levantar' : 'Aperte ESPAÇO para levantar';
    else if (this.player.carregando) dica = input.usandoGamepad ? 'Back: largar o amigo' : 'G: largar o amigo';
    else if (this.player.carona) dica = 'Zzz… indo nas costas de alguém';
    else if (this.rede && !this.player.caido && this.amigoPerto(true)) {
      const a = this.amigoPerto(true)!;
      dica = `${a.nome} apagou · G carregar${this.itemMao === 'agua' ? ' · V jogar água' : ''}`;
    } else if (this.trabalho.minijogo) dica = null;
    else if (this.estavaPreso) dica = `🚔 No xadrez da Guarda · ${this.trabalho.detidoSeg() || '…'} s para sair`;
    else if (!this.player.caido && !this.loja.aberta && !this.painel.aberto && this.trabalho.dica()) dica = this.trabalho.dica();
    else if (this.sinuca.mirando) dica = this.sinuca.forca !== null ? (input.usandoGamepad ? 'Mira: analógico · segure A · Back sai' : 'Mira: mouse · segure ESPAÇO · G sai') : null;
    else if (!this.player.caido && !this.loja.aberta && !this.painel.aberto && !perto) {
      const p = this.player.posicaoPes();
      dica = this.jogos.dica(p.x, p.z) ?? this.sinuca.dica(p.x, p.z) ?? (this.tvj.pertoJuke(p.x, p.z) ? 'G · jukebox' : this.tvj.pertoTv(p.x, p.z) ? 'G · controle da TV' : null);
    }
    const ps = this.player.posicaoPes();
    this.hud.sinuca(this.sinuca.placar(ps.x, ps.z) ?? (this.jogos.sentado ? null : this.jogos.placar(ps.x, ps.z)));
    this.hud.forca(this.sinuca.forca);
    this.hud.atualizar(dt, this.relogio, dica, input.usandoGamepad);
    this.hud.bolsa(this.player.fumante.bolsa, this.player.fumante.fumo, this.economia.perfil.carteira, this.itemMao);
    this.renderer.render(this.tempo, dt);
  }
}
