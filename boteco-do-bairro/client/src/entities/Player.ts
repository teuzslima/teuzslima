import * as THREE from 'three';
import { GROUP, PLAYER, alturaChao, angleDelta, groups, hardLanding, moveVector, shouldStumble, type MsgMov } from '@boteco/shared';
import { RAPIER, type Physics } from '../physics/Physics';
import type { Input } from '../core/Input';
import { tocar } from '../audio/Sfx';
import { Character, type Aparencia } from './Character';
import { Ragdoll } from './Ragdoll';
import { PARTES_LISTA, novaPose, poseAnimada, type Emote, type ParamsPose } from './pose';
import { Fumante } from '../gameplay/Fumante';
import type { Fumaca } from '../render/Fumaca';
import type { AssetRegistry } from '../assets/AssetRegistry';

const ALTURA_CENTRO = PLAYER.capsuleHalfHeight + PLAYER.capsuleRadius;

export interface EventosPlayer {
  /** O jogador deu um empurrão: origem (peito) e direção (frente). */
  aoEmpurrar(origem: THREE.Vector3, dir: THREE.Vector3): void;
  /** Mensagem curta para o jogador (toast). */
  aviso(msg: string): void;
  /** Levantou a garrafa para brindar. */
  aoBrindar?(): void;
}

/**
 * Jogador local: cápsula cinemática com character controller do Rapier enquanto está em pé,
 * ragdoll dinâmico quando cai. Movimento, pulo, tropeço, emotes e empurrão.
 */
export class Player {
  readonly char: Character;
  readonly fumante: Fumante;
  /** Mãos ocupadas (enrolando): não anda nem faz ações. */
  ocupado = false;
  /** Digitando no chat: fica parado, sem ações (mas sem pose de enrolar). */
  pausado = false;
  private enrolarPose = 0;
  /** O que o minijogo de enrolar mostra nas mãos (o Game preenche a cada quadro). */
  seda = 0;
  sedaTabaco = 0;
  /** M3 (o Game preenche): 0..1 de bebedeira, apagado, ressaca, item na mão e carona. */
  bebado = 0;
  apagado = false;
  fatorRessaca = 1;
  itemMao = '';
  carregando = false;
  /** Onde fica deitado quando está nas costas de alguém (null = no chão). */
  carona: { pos: THREE.Vector3; yaw: number } | null = null;
  private naCarona = false;
  /** Sentado numa cadeira de mesa de jogo: `pos` = onde ficam os pés do boneco (já na altura do assento). */
  sentado: { pos: THREE.Vector3; yaw: number } | null = null;
  private naCadeira = false;
  private beberT = -1;
  private carregarPose = 0;
  private cambaleioT = 0;
  private body: RAPIER.RigidBody;
  private collider: RAPIER.Collider;
  private ctrl: RAPIER.KinematicCharacterController;
  private ragdoll: Ragdoll | null = null;

  readonly vel = new THREE.Vector3();
  yaw = 0;
  private noChao = true;
  private tempoNoAr = 0;
  private fase = 0;
  private t = 0;
  private emote: Emote = 'nenhum';
  private brindeT = 0;
  private empurraoT = 0;
  private cooldownTropeco = 0;
  private tempoCaido = 0;
  private pose = novaPose();
  private params: ParamsPose = { fase: 0, andar: 0, correr: 0, noAr: false, emote: 'nenhum', t: 0, empurrao: 0, balanco: 0 };
  private readonly pes = new THREE.Vector3();
  /** Pés no passo de física anterior e a posição desenhada (interpolada entre os dois). */
  private readonly pesAntes = new THREE.Vector3();
  private readonly pesVisual = new THREE.Vector3();
  private readonly _n = new THREE.Vector3();
  private readonly filtro = groups(GROUP.PLAYER, GROUP.WORLD | GROUP.FINO | GROUP.PROP | GROUP.PLAYER);

  constructor(
    private fisica: Physics,
    scene: THREE.Scene,
    aparencia: Aparencia,
    private spawn: { x: number; y: number; z: number },
    private eventos: EventosPlayer,
    fumaca: Fumaca,
    assets?: AssetRegistry,
  ) {
    this.char = new Character(aparencia);
    scene.add(this.char.grupo);
    this.fumante = new Fumante(this.char, fumaca, (m) => eventos.aviso(m), assets);

    const w = fisica.world;
    this.body = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y + ALTURA_CENTRO, spawn.z));
    this.collider = w.createCollider(
      RAPIER.ColliderDesc.capsule(PLAYER.capsuleHalfHeight, PLAYER.capsuleRadius).setCollisionGroups(this.filtro),
      this.body,
    );
    this.ctrl = w.createCharacterController(0.02);
    this.ctrl.setUp({ x: 0, y: 1, z: 0 });
    this.ctrl.enableAutostep(0.32, 0.15, false);
    this.ctrl.enableSnapToGround(0.3);
    this.ctrl.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    this.ctrl.setMinSlopeSlideAngle((35 * Math.PI) / 180);
    this.ctrl.setApplyImpulsesToDynamicBodies(true);
    this.ctrl.setCharacterMass(70);
    this.pes.set(spawn.x, spawn.y, spawn.z);
    this.pesAntes.copy(this.pes);
    this.pesVisual.copy(this.pes);
    this.yaw = Math.PI; // nasce olhando para o bar (-Z)
  }

  get caido(): boolean {
    return this.ragdoll !== null;
  }

  /** Há quanto tempo está no chão (para a dica "aperte Espaço"). */
  get podeLevantar(): boolean {
    return this.ragdoll !== null && this.tempoCaido > 0.9;
  }

  /** 0..1 da mão levando a bebida à boca. */
  get beber(): number {
    if (this.beberT < 0) return 0;
    return THREE.MathUtils.smoothstep(this.beberT, 0, 0.35) * (1 - THREE.MathUtils.smoothstep(this.beberT, 1.1, 1.5));
  }

  /** Começa o gole/mordida. Devolve false se não dá agora. */
  comecarBeber(): boolean {
    if (this.ragdoll || this.naCarona || this.beberT >= 0) return false;
    this.beberT = 0;
    this.emote = 'nenhum';
    return true;
  }

  get bebendo(): boolean {
    return this.beberT >= 0;
  }

  get emoteAtual(): Emote {
    return this.emote;
  }

  /** Ponto que a câmera segue. */
  foco(out: THREE.Vector3): THREE.Vector3 {
    if (this.ragdoll) return this.ragdoll.posTronco(out).add(new THREE.Vector3(0, 0.55, 0));
    if (this.naCarona) return out.copy(this.pes).add(new THREE.Vector3(0, 0.6, 0));
    return out.copy(this.pesVisual).add(new THREE.Vector3(0, 1.35, 0));
  }

  posicaoPes(): THREE.Vector3 {
    return this.pes;
  }

  /** Passo fixo da física. */
  fixedUpdate(dt: number, input: Input, camYaw: number): void {
    this.pesAntes.copy(this.pes);
    this.cooldownTropeco = Math.max(0, this.cooldownTropeco - dt);
    // Nas costas de alguém: vai junto, deitado (sem física própria)
    if (this.carona) {
      if (!this.naCarona) this.subirNasCostas();
      this.pes.copy(this.carona.pos);
      this.yaw = this.carona.yaw;
      this.body.setNextKinematicTranslation({ x: this.pes.x, y: this.pes.y + ALTURA_CENTRO, z: this.pes.z });
      input.limparAcoes();
      return;
    }
    if (this.naCarona) this.descerDasCostas();
    if (this.sentado && !this.ragdoll && !this.apagado) {
      if (!this.naCadeira) {
        this.collider.setEnabled(false);
        this.naCadeira = true;
        this.vel.set(0, 0, 0);
        this.beberT = -1;
      }
      this.pes.copy(this.sentado.pos);
      this.yaw = this.sentado.yaw;
      this.emote = 'sentar';
      this.body.setNextKinematicTranslation({ x: this.pes.x, y: this.pes.y + ALTURA_CENTRO, z: this.pes.z });
      return;
    }
    if (this.naCadeira) this.levantarDaCadeira();
    if (this.apagado && !this.ragdoll) {
      tocar('pancada', 0.6);
      this.cair(this.frente().multiplyScalar(1.5).setY(1), new THREE.Vector3(Math.random() * 2, 0, Math.random() * 2));
    }
    if (this.ragdoll) {
      this.tempoCaido += dt;
      this.ragdoll.quieto(dt);
      if (!this.apagado && this.podeLevantar && (input.consumir('pular') || input.consumir('cair'))) this.levantar();
      if (this.apagado) input.limparAcoes();
      input.consumir('empurrar');
      return;
    }

    // Ações (com as mãos ocupadas, o minijogo é quem lê o input)
    const livre = !this.ocupado && !this.pausado;
    if (livre && input.consumir('fumar')) this.fumante.alternar();
    if (livre && !this.carregando && input.consumir('cair')) {
      const f = this.frente();
      this.cair(f.multiplyScalar(4.5).add(new THREE.Vector3(0, 3.8, 0)).add(this.vel), new THREE.Vector3(-4 + Math.random() * 8, Math.random() * 4, -4 + Math.random() * 8));
      return;
    }
    if (livre && input.consumir('acenar')) this.emote = this.emote === 'acenar' ? 'nenhum' : 'acenar';
    if (livre && input.consumir('dancar')) this.emote = this.emote === 'dancar' ? 'nenhum' : 'dancar';
    if (livre && input.consumir('sentar')) this.emote = this.emote === 'sentar' ? 'nenhum' : 'sentar';
    if (livre && input.consumir('deitar')) this.emote = this.emote === 'deitar' ? 'nenhum' : 'deitar';
    if (livre && input.consumir('brindar')) {
      this.emote = 'brindar';
      this.brindeT = 2.2;
      this.eventos.aoBrindar?.();
    }
    if (this.emote === 'brindar') {
      this.brindeT -= dt;
      if (this.brindeT <= 0) this.emote = 'nenhum';
    }
    if (livre && input.consumir('empurrar') && this.empurraoT <= 0) {
      this.empurraoT = 0.4;
      this.emote = 'nenhum';
      tocar('empurrao', 0.6);
      const o = this.pes.clone().add(new THREE.Vector3(0, 0.9, 0));
      this.eventos.aoEmpurrar(o, this.frente());
    }
    this.empurraoT = Math.max(0, this.empurraoT - dt);

    // Movimento desejado (bêbado, o controle "puxa" para os lados)
    const mv = livre ? moveVector(input.frente, input.lado, camYaw) : { x: 0, z: 0 };
    const intensidade = Math.hypot(mv.x, mv.z);
    if (intensidade > 0.05 && this.bebado > 0) {
      const desvio = (Math.sin(this.t * 0.9) * 0.7 + Math.sin(this.t * 2.3 + 1) * 0.3) * this.bebado * 0.75;
      const c = Math.cos(desvio);
      const sn = Math.sin(desvio);
      const x = mv.x * c - mv.z * sn;
      mv.z = mv.x * sn + mv.z * c;
      mv.x = x;
    }
    if (intensidade > 0.05) this.emote = 'nenhum';
    const correndo = input.correndo && !this.carregando;
    let vmax = correndo ? PLAYER.runSpeed * this.fumante.fatorCorrida * this.fatorRessaca : PLAYER.walkSpeed;
    if (this.carregando) vmax *= 0.7;
    // Bêbado de verdade tropeça nos próprios pés
    this.cambaleioT -= dt;
    if (this.bebado > 0.45 && intensidade > 0.3 && this.noChao && this.cambaleioT <= 0) {
      this.cambaleioT = 1;
      const chance = (this.bebado - 0.45) * (correndo ? 0.5 : 0.12);
      if (Math.random() < chance && !this.carregando) {
        tocar('tropeco');
        this.eventos.aviso('Opa! O chão mexeu.');
        this.cair(this.vel.clone().multiplyScalar(1.1).setY(1.8), new THREE.Vector3(5 * Math.cos(this.yaw), 0, -5 * Math.sin(this.yaw)));
        return;
      }
    }
    const alvoX = mv.x * vmax;
    const alvoZ = mv.z * vmax;
    const acc = (this.noChao || this.tempoNoAr < 0.15 ? PLAYER.accel : PLAYER.accel * 0.35) * dt;
    const dx = alvoX - this.vel.x;
    const dz = alvoZ - this.vel.z;
    const dl = Math.hypot(dx, dz);
    if (dl > acc) {
      this.vel.x += (dx / dl) * acc;
      this.vel.z += (dz / dl) * acc;
    } else {
      this.vel.x = alvoX;
      this.vel.z = alvoZ;
    }

    if (livre && this.noChao && !this.carregando && input.consumir('pular')) {
      this.vel.y = PLAYER.jumpSpeed;
      this.noChao = false;
      this.emote = 'nenhum';
      tocar('pulo', 0.5);
    }
    this.vel.y -= PLAYER.gravity * dt;
    const vyAntes = this.vel.y;

    // No chão, a gravidade não entra no movimento pedido: o snap-to-ground já cola o pé.
    // (Empurrar para baixo um chão com contato a distância zero às vezes trava o passo inteiro.)
    const dy = this.noChao && this.vel.y <= 0 ? 0 : this.vel.y * dt;
    this.ctrl.computeColliderMovement(this.collider, { x: this.vel.x * dt, y: dy, z: this.vel.z * dt }, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, this.filtro);
    const m = this.ctrl.computedMovement();
    const p = this.body.translation();
    const novo = { x: p.x + m.x, y: p.y + m.y, z: p.z + m.z };
    this.body.setNextKinematicTranslation(novo);
    this.pes.set(novo.x, novo.y - ALTURA_CENTRO, novo.z);

    // Bateu em parede: tira só a parte da velocidade que entra nela (desliza rente).
    // Chão, degrau e emenda de colisor (normal para cima) não freiam nada.
    for (let i = 0; i < this.ctrl.numComputedCollisions(); i++) {
      const c = this.ctrl.computedCollision(i);
      if (!c) continue;
      const n = this._n.set(c.normal2.x, 0, c.normal2.z);
      if (Math.abs(c.normal2.y) > 0.6 || n.lengthSq() < 1e-6) continue;
      // contato na altura do pé é meio-fio/degrau: o autostep sobe, não é parede
      if (c.witness2.y - (novo.y - ALTURA_CENTRO) < 0.36) continue;
      n.normalize();
      // a normal tem que apontar do obstáculo para o boneco (o sinal muda entre versões)
      if ((novo.x - c.witness2.x) * n.x + (novo.z - c.witness2.z) * n.z < 0) n.negate();
      const contra = this.vel.x * n.x + this.vel.z * n.z;
      if (contra < 0) {
        this.vel.x -= n.x * contra;
        this.vel.z -= n.z * contra;
      }
    }

    const estavaNoChao = this.noChao;
    this.noChao = this.ctrl.computedGrounded();
    if (this.noChao) {
      this.tempoNoAr = 0;
      if (this.vel.y < 0) this.vel.y = 0;
      if (!estavaNoChao && hardLanding(vyAntes, PLAYER.fallRagdollSpeed)) {
        tocar('pancada');
        this.cair(this.vel.clone().setY(-2), new THREE.Vector3(Math.random() * 3, 0, Math.random() * 3));
        return;
      }
    } else {
      this.tempoNoAr += dt;
      if (m.y < this.vel.y * dt * 0.5 && this.vel.y > 0) this.vel.y = 0; // bateu a cabeça
    }

    // Tropeçar correndo em objeto leve
    const hv = Math.hypot(this.vel.x, this.vel.z);
    for (let i = 0; i < this.ctrl.numComputedCollisions(); i++) {
      const c = this.ctrl.computedCollision(i);
      const b = c?.collider?.parent();
      if (!b || !b.isDynamic() || this.cooldownTropeco > 0) continue;
      this.cooldownTropeco = 0.7;
      if (
        shouldStumble({
          horizontalSpeed: hv,
          propMass: b.mass(),
          minSpeed: PLAYER.stumbleMinSpeed,
          maxMass: PLAYER.stumbleMaxMass,
          chance: PLAYER.stumbleChance,
          rng: Math.random,
        })
      ) {
        tocar('tropeco');
        const f = this.vel.clone().multiplyScalar(1.15).setY(2.2);
        this.cair(f, new THREE.Vector3(6 * Math.cos(this.yaw), 0, -6 * Math.sin(this.yaw)));
        return;
      }
    }

    // Virar para onde anda
    if (intensidade > 0.1) {
      const alvo = Math.atan2(mv.x, mv.z);
      this.yaw += angleDelta(this.yaw, alvo) * Math.min(1, dt * 12);
    }

    if (this.pes.y < -15) this.teleportar(this.spawn);
  }

  /** Atualização visual por frame. */
  update(dt: number, alfa = 1): void {
    this.t += dt;
    // a física roda a 60 Hz e a tela em outra taxa: desenha entre os dois últimos passos
    if (this.pesAntes.distanceToSquared(this.pes) > 1) this.pesVisual.copy(this.pes);
    else this.pesVisual.lerpVectors(this.pesAntes, this.pes, THREE.MathUtils.clamp(alfa, 0, 1));
    this.fumante.update(dt, this.ragdoll !== null);
    this.enrolarPose = THREE.MathUtils.lerp(this.enrolarPose, this.ocupado ? 1 : 0, 1 - Math.exp(-dt * 8));
    this.carregarPose = THREE.MathUtils.lerp(this.carregarPose, this.carregando ? 1 : 0, 1 - Math.exp(-dt * 6));
    if (this.beberT >= 0) {
      this.beberT += dt;
      if (this.beberT > 1.6) this.beberT = -1;
    }
    if (this.naCarona) {
      posarNaCarona(this.char, this.pes, this.yaw, this.params, this.t, this.pose, dt);
      return;
    }
    if (this.ragdoll) {
      this.ragdoll.sincronizar(this.char.partes);
      this.char.posicionarCigarro(0);
      this.char.posicionarSeda(0);
      return;
    }
    const hv = Math.hypot(this.vel.x, this.vel.z);
    this.fase += dt * hv * 3.1;
    const g = this.char.grupo;
    g.position.copy(this.pesVisual);
    g.rotation.set(0, this.yaw, 0);
    const pr = this.params;
    pr.fase = this.fase;
    pr.andar = THREE.MathUtils.clamp(hv / PLAYER.walkSpeed, 0, 1);
    pr.correr = THREE.MathUtils.clamp((hv - PLAYER.walkSpeed) / (PLAYER.runSpeed - PLAYER.walkSpeed), 0, 1);
    pr.noAr = !this.noChao && this.tempoNoAr > 0.08;
    pr.emote = this.emote;
    pr.t = this.t;
    pr.empurrao = this.empurraoT > 0 ? Math.sin((this.empurraoT / 0.4) * Math.PI) : 0;
    // Leve balanço permanente: o boneco nunca está 100% firme.
    pr.balanco = Math.sin(this.t * 1.3) * 0.035 + Math.sin(this.t * 1.7) * 0.22 * this.bebado;
    pr.fumar = this.fumante.fumar;
    pr.tosse = this.fumante.tosse;
    // sentado na mesa de jogo: as duas mãos na frente, segurando as cartas
    pr.enrolar = this.naCadeira ? 0.55 : this.enrolarPose;
    pr.beber = this.beber;
    pr.carregar = this.carregarPose;
    this.char.itemMao = this.carregando ? '' : this.itemMao;
    this.char.comGarrafa = this.emote === 'brindar';
    this.char.aplicarPose(poseAnimada(pr, this.pose), dt);
    this.char.posicionarCigarro(pr.fumar);
    this.char.posicionarSeda(this.seda, this.sedaTabaco);
  }

  /** Entra em ragdoll com a velocidade e giro dados. */
  cair(vel: THREE.Vector3, giro: THREE.Vector3): void {
    if (this.ragdoll) return;
    const mundo = this.char.capturarMundo();
    this.char.grupo.position.set(0, 0, 0);
    this.char.grupo.rotation.set(0, 0, 0);
    this.ragdoll = new Ragdoll(this.fisica, mundo, vel, giro);
    this.collider.setEnabled(false);
    this.tempoCaido = 0;
    this.emote = 'nenhum';
    this.empurraoT = 0;
  }

  private subirNasCostas(): void {
    if (this.ragdoll) {
      this.ragdoll.destruir();
      this.ragdoll = null;
    }
    this.collider.setEnabled(false);
    this.naCarona = true;
    this.beberT = -1;
    this.vel.set(0, 0, 0);
  }

  /** Levanta da cadeira: dá um passo para trás (longe da mesa) e volta a ter corpo. */
  private levantarDaCadeira(): void {
    this.naCadeira = false;
    this.sentado = null;
    this.emote = 'nenhum';
    if (this.ragdoll) return; // derrubaram da cadeira: o ragdoll cuida do resto
    const f = this.frente();
    const x = this.pes.x - f.x * 0.75;
    const z = this.pes.z - f.z * 0.75;
    const hit = this.fisica.raycastWorld(x, this.pes.y + 1, z, 0, -1, 0, 4);
    const chao = hit !== null ? this.pes.y + 1 - hit : alturaChao(x, z);
    this.teleportar({ x, y: chao + 0.02, z });
    this.collider.setEnabled(true);
    this.emote = 'nenhum';
  }

  get naMesa(): boolean {
    return this.naCadeira;
  }

  /** Largaram: se ainda apagado, cai no chão; se acordou, fica de pé. */
  private descerDasCostas(): void {
    this.naCarona = false;
    const hit = this.fisica.raycastWorld(this.pes.x, this.pes.y + 1.5, this.pes.z, 0, -1, 0, 6);
    const chao = hit !== null ? this.pes.y + 1.5 - hit : alturaChao(this.pes.x, this.pes.z);
    this.teleportar({ x: this.pes.x, y: chao + 0.02, z: this.pes.z });
    this.collider.setEnabled(true);
    this.char.grupo.position.copy(this.pes);
    this.char.grupo.rotation.set(0, this.yaw, 0);
    if (this.apagado) {
      this.pes.y += 0.8;
      this.cair(new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0));
    }
  }

  /** Recebe um empurrão de fora (prop voando, outro jogador no M2). */
  empurrado(impulso: THREE.Vector3): void {
    if (this.naCarona) return;
    if (this.ragdoll) this.ragdoll.impulso(impulso);
    else this.cair(impulso.clone().multiplyScalar(1 / 20).setY(2.5), new THREE.Vector3(2, 0, 2));
  }

  levantar(): void {
    if (!this.ragdoll) return;
    const tronco = this.ragdoll.posTronco();
    const frente = this.ragdoll.frenteTronco();
    const mundo = this.char.capturarMundo();
    this.ragdoll.destruir();
    this.ragdoll = null;

    const hit = this.fisica.raycastWorld(tronco.x, tronco.y + 0.6, tronco.z, 0, -1, 0, 5);
    const chao = hit !== null ? tronco.y + 0.6 - hit : alturaChao(tronco.x, tronco.z);
    this.teleportar({ x: tronco.x, y: chao + 0.02, z: tronco.z });
    this.yaw = Math.atan2(frente.x, frente.z);
    this.char.grupo.position.copy(this.pes);
    this.char.grupo.rotation.set(0, this.yaw, 0);
    this.char.iniciarLevantar(mundo);
    this.collider.setEnabled(true);
  }

  teleportar(p: { x: number; y: number; z: number }): void {
    this.body.setTranslation({ x: p.x, y: p.y + ALTURA_CENTRO, z: p.z }, true);
    this.body.setNextKinematicTranslation({ x: p.x, y: p.y + ALTURA_CENTRO, z: p.z });
    this.pes.set(p.x, p.y, p.z);
    this.pesAntes.copy(this.pes);
    this.pesVisual.copy(this.pes);
    this.vel.set(0, 0, 0);
    this.noChao = false;
  }

  /** Estado para mandar à sala (20×/s). */
  estadoRede(): MsgMov {
    const pr = this.params;
    let rag: number[] | undefined;
    if (this.ragdoll) {
      // no ragdoll as partes ficam em coordenadas do mundo (grupo na origem)
      rag = [];
      for (const k of PARTES_LISTA) {
        const o = this.char.partes[k];
        rag.push(o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w);
      }
    }
    const r = (n: number) => Math.round(n * 1000) / 1000;
    return {
      p: [r(this.pes.x), r(this.pes.y), r(this.pes.z)],
      yaw: r(this.yaw),
      andar: r(pr.andar),
      correr: r(pr.correr),
      noAr: pr.noAr,
      emote: this.naCarona ? 'deitar' : this.emote,
      mao: this.carregando ? '' : this.itemMao,
      beber: r(this.beber),
      fumando: this.fumante.fumo?.tipo ?? '',
      fumar: r(this.fumante.fumar),
      tosse: r(this.fumante.tosse),
      enrolar: r(this.enrolarPose),
      seda: this.seda,
      rag: rag?.map(r),
    };
  }

  frente(): THREE.Vector3 {
    return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }
}

/**
 * Pose de quem está nas costas de alguém: deitado atravessado nos ombros.
 * `pes` é o ponto nos ombros de quem carrega; `yaw` é o de quem carrega.
 */
export function posarNaCarona(char: Character, pes: THREE.Vector3, yaw: number, pr: ParamsPose, t: number, pose: ReturnType<typeof novaPose>, dt: number): void {
  const g = char.grupo;
  // a pose "deitar" estende o corpo para -Z a partir da origem; atravessa nos ombros (yaw + 90°)
  const yawCorpo = yaw + Math.PI / 2;
  g.rotation.set(0, yawCorpo, 0);
  g.position.set(pes.x + Math.sin(yawCorpo) * 0.2, pes.y - 0.26, pes.z + Math.cos(yawCorpo) * 0.2);
  pr.andar = pr.correr = 0;
  pr.noAr = false;
  pr.emote = 'deitar';
  pr.t = t;
  pr.empurrao = 0;
  pr.balanco = 0;
  pr.fumar = pr.tosse = pr.enrolar = pr.beber = pr.carregar = 0;
  char.itemMao = '';
  char.comGarrafa = false;
  char.aplicarPose(poseAnimada(pr, pose), dt);
  char.posicionarCigarro(0);
  char.posicionarSeda(0);
}
