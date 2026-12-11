import * as THREE from 'three';
import { PHYSICS_STEP, PROPS, SPAWN_PADRAO } from '@boteco/shared';
import { Renderer } from '../render/Renderer';
import { Sky } from '../render/Sky';
import { Physics } from '../physics/Physics';
import { AssetRegistry } from '../assets/AssetRegistry';
import { Bairro } from '../world/Bairro';
import { Props } from '../world/Props';
import { Player } from '../entities/Player';
import { aparenciaAleatoria } from '../entities/Character';
import { ThirdPersonCamera } from '../gameplay/ThirdPersonCamera';
import { Hud } from '../ui/Hud';
import { Input } from './Input';
import { Fumaca } from '../render/Fumaca';
import { Enrolar } from '../gameplay/Enrolar';

/** Minutos de jogo por segundo real (M1: a noite anda devagar; ciclo completo no M6). */
const RELOGIO_VELOCIDADE = 0.5;

export class Game {
  readonly renderer: Renderer;
  readonly fisica = new Physics();
  readonly input: Input;
  readonly hud: Hud;
  private sky: Sky;
  private bairro!: Bairro;
  private props!: Props;
  player!: Player;
  private cam!: ThirdPersonCamera;
  private assets = new AssetRegistry();
  private fumaca!: Fumaca;
  private enrolar!: Enrolar;
  private acumulador = 0;
  private tempo = 0;
  private relogio = 19 * 60 + 40;
  private ultimo = performance.now();
  private foco = new THREE.Vector3();

  constructor(private container: HTMLElement) {
    this.renderer = new Renderer(container);
    this.input = new Input(this.renderer.canvas);
    this.hud = new Hud(container);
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
    this.player = new Player(
      this.fisica,
      scene,
      aparenciaAleatoria(),
      SPAWN_PADRAO,
      {
        aoEmpurrar: (o, d) => this.props.empurrar(o, d),
        aviso: (m) => this.hud.toast(m),
      },
      this.fumaca,
      this.assets,
    );
    this.cam = new ThirdPersonCamera(this.renderer.camera, this.fisica);

    this.hud.elementoEntrada.addEventListener('click', () => this.renderer.canvas.requestPointerLock?.());
    // Assentar os props antes de começar
    for (let i = 0; i < 30; i++) this.fisica.step();
    this.ultimo = performance.now();
    this.renderer.gl.setAnimationLoop(() => this.quadro());
  }

  private quadro(): void {
    const agora = performance.now();
    const dt = Math.min(0.1, (agora - this.ultimo) / 1000);
    this.ultimo = agora;
    this.tempo += dt;
    this.relogio += dt * RELOGIO_VELOCIDADE;

    const input = this.input;
    input.atualizar();
    this.hud.emJogo = input.travado || input.usandoGamepad;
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
    this.props.update(dt);
    this.fumaca.update(dt);
    this.player.foco(this.foco);
    this.cam.update(dt, input, this.foco);
    this.bairro.update(dt, this.foco, this.tempo);
    this.sky.seguir(this.foco);

    let dica: string | null = null;
    if (this.player.podeLevantar) dica = input.usandoGamepad ? 'Aperte A para levantar' : 'Aperte ESPAÇO para levantar';
    this.hud.atualizar(dt, this.relogio, dica, input.usandoGamepad);
    this.hud.bolsa(this.player.fumante.bolsa, this.player.fumante.fumo);
    this.renderer.render(this.tempo);
  }
}
