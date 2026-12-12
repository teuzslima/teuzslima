import * as THREE from 'three';
import { CARTEIRA_INICIAL, PHYSICS_STEP, PROPS, SALA, SPAWN_PADRAO, aparenciaAleatoria, comprar, pertoDoBalcao, sanitizarChat, sanitizarNome, validarAparencia, type Aparencia } from '@boteco/shared';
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
  /** Dinheiro de mentirinha (B$). Ainda não é salvo: no M3 vai para o servidor. */
  private carteira = CARTEIRA_INICIAL;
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
    this.loja.aoComprar = (item) => {
      const r = comprar(this.carteira, this.player.fumante.bolsa, item);
      this.carteira = r.carteira;
      this.loja.carteira(this.carteira);
      tocar(r.ok ? 'acerto' : 'erro', 0.6);
      return r;
    };
    this.loja.aoFechar = () => this.renderer.canvas.requestPointerLock?.();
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
      });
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
    if (this.rede) this.rede.chat(t);
    else {
      this.social.mensagem(this.perfil.nome, t, true);
      this.social.falar(ID_LOCAL, t);
    }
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
    this.hud.emJogo = input.travado || input.usandoGamepad || this.social.digitando || this.loja.aberta;
    if (this.social.digitando) input.limparAcoes();
    if (input.consumir('ajuda')) this.hud.alternarAjuda();
    if (input.consumir('fps')) this.hud.alternarFps();

    // Enrolar tabaco (minijogo): começa com R, lê o input antes do jogador
    if (input.consumir('enrolar')) {
      if (this.enrolar.ativo || this.player.caido) {
        /* ignora */
      } else {
        const erro = this.enrolar.iniciar(this.player.fumante.bolsa);
        if (erro) this.hud.toast(erro);
      }
    }
    if (this.enrolar.ativo) {
      const r = this.enrolar.update(dt, input);
      if (r && r.frase === 'Desistiu de enrolar.') this.hud.toast(r.frase);
      if (!this.enrolar.maosOcupadas && this.player.ocupado) input.limparAcoes();
    }
    this.player.ocupado = this.enrolar.maosOcupadas;
    this.player.seda = this.enrolar.seda;
    this.player.sedaTabaco = this.enrolar.nivelTabaco;
    // Balcão do mercadinho
    const pes = this.player.posicaoPes();
    const perto = pertoDoBalcao(pes.x, pes.z) && !this.player.caido && !this.enrolar.ativo;
    if (input.consumir('comprar')) {
      if (this.loja.aberta) this.loja.fechar();
      else if (perto) this.loja.abrir(this.carteira);
      else this.hud.toast('Compra é no balcão do Mercadinho Arretado.');
    }
    if (this.loja.aberta && !perto) this.loja.fechar();
    if (this.loja.aberta) input.limparAcoes();
    this.loja.perto = perto;
    this.player.pausado = this.social.digitando || this.loja.aberta;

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

    this.player.update(dt);
    this.sincronizarRede(dt);
    this.props.update(dt);
    if (this.rede?.pronto) this.props.sincronizarRede(this.rede, dt);
    this.fumaca.update(dt);
    this.player.foco(this.foco);
    this.cam.update(dt, input, this.foco);
    this.bairro.update(dt, this.foco, this.tempo);
    this.sky.seguir(this.foco);

    // nomes e balões
    const cam = this.renderer.camera;
    this.social.inicioQuadro();
    for (const r of this.remotos.values()) this.social.etiqueta(r.id, r.nome, r.topo(this._v), cam, dt);
    const topoEu = this.player.caido ? this.player.foco(this._v).add(new THREE.Vector3(0, 0.3, 0)) : this._v.copy(this.player.posicaoPes()).add(new THREE.Vector3(0, 2.0, 0));
    this.social.etiqueta(ID_LOCAL, this.perfil.nome, topoEu, cam, dt, true);
    this.social.fimQuadro();

    let dica: string | null = null;
    if (this.player.podeLevantar) dica = input.usandoGamepad ? 'Aperte A para levantar' : 'Aperte ESPAÇO para levantar';
    this.hud.atualizar(dt, this.relogio, dica, input.usandoGamepad);
    this.hud.bolsa(this.player.fumante.bolsa, this.player.fumante.fumo, this.carteira);
    this.renderer.render(this.tempo);
  }
}
