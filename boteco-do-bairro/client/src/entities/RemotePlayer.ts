import * as THREE from 'three';
import { GROUP, PLAYER, SALA, TAM_RAGDOLL, aparenciaAleatoria, groups, validarAparencia, type EmoteRede } from '@boteco/shared';
import { RAPIER, type Physics } from '../physics/Physics';
import type { Fumaca } from '../render/Fumaca';
import type { JogadorRede } from '../net/Rede';
import { Character } from './Character';
import { posarNaCarona } from './Player';
import { PARTES_LISTA, novaPose, poseAnimada, type ParamsPose, type Pose } from './pose';

const ALTURA_CENTRO = PLAYER.capsuleHalfHeight + PLAYER.capsuleRadius;
const MAX_BUFFER = 30;

interface Foto {
  t: number;
  pos: THREE.Vector3;
  yaw: number;
  andar: number;
  correr: number;
  noAr: boolean;
  emote: EmoteRede;
  fumando: string;
  fumar: number;
  tosse: number;
  enrolar: number;
  seda: number;
  mao: string;
  beber: number;
  rag: Pose | null;
}

/** Ângulo interpolado pelo caminho mais curto. */
function lerpAngulo(a: number, b: number, k: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

function ragParaPose(r: ArrayLike<number>): Pose | null {
  if (r.length !== TAM_RAGDOLL) return null;
  const p = novaPose();
  PARTES_LISTA.forEach((k, i) => {
    const o = i * 7;
    p[k].pos.set(r[o], r[o + 1], r[o + 2]);
    p[k].quat.set(r[o + 3], r[o + 4], r[o + 5], r[o + 6]).normalize();
  });
  return p;
}

/**
 * Outro jogador da sala: interpola as fotos que chegam do servidor (com ~110 ms de atraso),
 * anima o boneco com a mesma pose procedural e tem uma cápsula cinemática para dar encontrão.
 */
export class RemotePlayer {
  readonly char: Character;
  private fotos: Foto[] = [];
  private ultimoSeq = -1;
  private body: RAPIER.RigidBody;
  private collider: RAPIER.Collider;
  private fase = 0;
  private t = Math.random() * 10;
  private pose = novaPose();
  private poseRag = novaPose();
  private params: ParamsPose = { fase: 0, andar: 0, correr: 0, noAr: false, emote: 'nenhum', t: 0, empurrao: 0, balanco: 0 };
  private caidoAntes = false;
  private cigarro = new THREE.Group();
  private fiapoT = 0;
  private baforou = false;
  readonly posicao = new THREE.Vector3();
  yaw = 0;
  caido = false;
  emote: EmoteRede = 'nenhum';
  nome: string;
  /** Estado M3 mais recente (não interpolado). */
  teor = 0;
  apagado = false;
  carregadoPor = '';
  carregando = '';
  /** M5: emprego de serviço, o que leva na bandeja e se o carrinho tem licença. */
  emprego = '';
  bandeja = '';
  licenca = false;
  detido = false;
  /** Ombros de quem carrega este jogador (o Game preenche). */
  carona: { pos: THREE.Vector3; yaw: number } | null = null;
  private carregarPose = 0;

  constructor(
    readonly id: string,
    estado: JogadorRede,
    private fisica: Physics,
    private scene: THREE.Scene,
    private fumaca: Fumaca,
  ) {
    let ap = null;
    try {
      ap = validarAparencia(JSON.parse(estado.aparencia));
    } catch {
      /* aparência inválida: sorteia */
    }
    this.char = new Character(ap ?? aparenciaAleatoria());
    this.nome = estado.nome;
    scene.add(this.char.grupo);

    const w = fisica.world;
    this.body = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(estado.x, estado.y + ALTURA_CENTRO, estado.z));
    // só colide com jogadores: os props quem simula é o dono deles (posse), não esta cópia
    this.collider = w.createCollider(
      RAPIER.ColliderDesc.capsule(PLAYER.capsuleHalfHeight, PLAYER.capsuleRadius).setCollisionGroups(groups(GROUP.PLAYER, GROUP.PLAYER)),
      this.body,
    );

    // cigarro simples na mão direita (o visual completo com bolsa é só do jogador local)
    const papel = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.08, 8).rotateX(Math.PI / 2).translate(0, 0, 0.04), new THREE.MeshStandardMaterial({ color: '#f4f1ea' }));
    const ponta = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), new THREE.MeshStandardMaterial({ color: '#ff5a1f', emissive: '#ff3a00', emissiveIntensity: 1.2 }));
    ponta.position.z = 0.08;
    ponta.name = 'ponta';
    this.cigarro.add(papel, ponta);
    this.cigarro.scale.setScalar(2.1);
    this.cigarro.visible = false;
    this.char.suporteCigarro.add(this.cigarro);

    this.receber(estado, performance.now());
    this.posicao.set(estado.x, estado.y, estado.z);
  }

  /** Chamado a cada quadro com o estado mais recente do servidor; guarda só fotos novas. */
  receber(e: JogadorRede, agora: number): void {
    this.nome = e.nome;
    this.teor = e.teor ?? 0;
    this.apagado = !!e.apagado;
    this.emprego = e.emprego ?? '';
    this.bandeja = e.bandeja ?? '';
    this.licenca = !!e.licenca;
    this.detido = !!e.detido;
    this.carregadoPor = e.carregadoPor ?? '';
    this.carregando = e.carregando ?? '';
    if (e.seq === this.ultimoSeq) return;
    this.ultimoSeq = e.seq;
    this.fotos.push({
      t: agora,
      pos: new THREE.Vector3(e.x, e.y, e.z),
      yaw: e.yaw,
      andar: e.andar,
      correr: e.correr,
      noAr: e.noAr,
      emote: (e.emote as EmoteRede) || 'nenhum',
      fumando: e.fumando,
      fumar: e.fumar,
      tosse: e.tosse,
      enrolar: e.enrolar ?? 0,
      seda: e.seda ?? 0,
      mao: e.mao ?? '',
      beber: e.beber ?? 0,
      rag: e.caido ? ragParaPose(e.rag) : null,
    });
    if (this.fotos.length > MAX_BUFFER) this.fotos.shift();
  }

  update(dt: number, agora: number): void {
    this.t += dt;
    if (this.fotos.length === 0) return;
    const alvo = agora - SALA.atrasoInterpolacao;
    // acha o par de fotos em volta do instante alvo
    let a = this.fotos[0];
    let b = a;
    for (let i = this.fotos.length - 1; i >= 0; i--) {
      if (this.fotos[i].t <= alvo) {
        a = this.fotos[i];
        b = this.fotos[Math.min(i + 1, this.fotos.length - 1)];
        break;
      }
    }
    // descarta o que ficou velho (mantém uma antes do alvo)
    while (this.fotos.length > 2 && this.fotos[1].t <= alvo) this.fotos.shift();
    const k = b.t > a.t ? THREE.MathUtils.clamp((alvo - a.t) / (b.t - a.t), 0, 1) : 1;
    const f = k < 0.5 ? a : b;

    const antes = this.posicao.clone();
    this.posicao.lerpVectors(a.pos, b.pos, k);
    this.yaw = lerpAngulo(a.yaw, b.yaw, k);
    this.emote = f.emote;
    this.body.setNextKinematicTranslation({ x: this.posicao.x, y: this.posicao.y + ALTURA_CENTRO, z: this.posicao.z });

    if (this.carona) {
      // nas costas de alguém: vai deitado nos ombros de quem carrega
      this.collider.setEnabled(false);
      this.cigarro.visible = false;
      this.posicao.copy(this.carona.pos);
      posarNaCarona(this.char, this.carona.pos, this.carona.yaw, this.params, this.t, this.pose, dt);
      this.caido = false;
      this.caidoAntes = false;
      return;
    }
    const caido = a.rag !== null && b.rag !== null;
    this.collider.setEnabled(!caido);
    this.carregarPose = THREE.MathUtils.lerp(this.carregarPose, this.carregando ? 1 : 0, 1 - Math.exp(-dt * 6));
    this.char.itemMao = this.carregando ? '' : f.mao;
    this.char.comGarrafa = f.emote === 'brindar';
    this.cigarro.visible = f.fumando !== '';
    if (caido) {
      // ragdoll: as partes vêm em coordenadas do mundo
      const g = this.char.grupo;
      g.position.set(0, 0, 0);
      g.rotation.set(0, 0, 0);
      for (const p of PARTES_LISTA) {
        this.poseRag[p].pos.lerpVectors(a.rag![p].pos, b.rag![p].pos, k);
        this.poseRag[p].quat.slerpQuaternions(a.rag![p].quat, b.rag![p].quat, k);
        this.char.partes[p].position.copy(this.poseRag[p].pos);
        this.char.partes[p].quaternion.copy(this.poseRag[p].quat);
      }
      this.char.posicionarCigarro(0);
      this.char.posicionarSeda(0);
      this.caido = true;
      this.caidoAntes = true;
      return;
    }
    this.caido = false;
    const g = this.char.grupo;
    if (this.caidoAntes) {
      // levantou: mistura da pose do chão para a de pé
      const mundo = this.char.capturarMundo();
      g.position.copy(this.posicao);
      g.rotation.set(0, this.yaw, 0);
      this.char.iniciarLevantar(mundo);
      this.caidoAntes = false;
    }
    g.position.copy(this.posicao);
    g.rotation.set(0, this.yaw, 0);
    const hv = dt > 0 ? Math.hypot(this.posicao.x - antes.x, this.posicao.z - antes.z) / dt : 0;
    this.fase += dt * Math.min(hv, PLAYER.runSpeed * 1.2) * 3.1;
    const pr = this.params;
    pr.fase = this.fase;
    pr.andar = THREE.MathUtils.lerp(a.andar, b.andar, k);
    pr.correr = THREE.MathUtils.lerp(a.correr, b.correr, k);
    pr.noAr = f.noAr;
    pr.emote = f.emote;
    pr.t = this.t;
    const bebado = THREE.MathUtils.clamp((this.teor - 0.12) / 0.8, 0, 1);
    pr.balanco = Math.sin(this.t * 1.3) * 0.035 + Math.sin(this.t * 1.7) * 0.22 * bebado;
    pr.beber = THREE.MathUtils.lerp(a.beber, b.beber, k);
    pr.carregar = this.carregarPose;
    pr.fumar = THREE.MathUtils.lerp(a.fumar, b.fumar, k);
    pr.tosse = THREE.MathUtils.lerp(a.tosse, b.tosse, k);
    pr.enrolar = THREE.MathUtils.lerp(a.enrolar, b.enrolar, k);
    this.char.aplicarPose(poseAnimada(pr, this.pose), dt);
    this.char.posicionarCigarro(pr.fumar);
    this.char.posicionarSeda(f.seda);
    this.fumacaDoCigarro(dt, pr.fumar);
  }

  private fumacaDoCigarro(dt: number, fumar: number): void {
    if (!this.cigarro.visible) return;
    const ponta = this.cigarro.getObjectByName('ponta')!;
    this.fiapoT -= dt;
    if (this.fiapoT <= 0) {
      this.fiapoT = 0.35;
      const p = ponta.getWorldPosition(new THREE.Vector3());
      this.fumaca.emitir(p, new THREE.Vector3((Math.random() - 0.5) * 0.05, 0.25, (Math.random() - 0.5) * 0.05), { vida: 2.2, tam0: 0.03, tam1: 0.28, op: 0.35 });
    }
    // baforada quando a mão desce depois do trago
    if (fumar > 0.8) this.baforou = false;
    else if (fumar < 0.3 && !this.baforou) {
      this.baforou = true;
      const cab = this.char.partes.cabeca;
      const boca = new THREE.Vector3(0, -0.1, 0.36).applyQuaternion(cab.getWorldQuaternion(new THREE.Quaternion())).add(cab.getWorldPosition(new THREE.Vector3()));
      const frente = new THREE.Vector3(Math.sin(this.yaw), 0.3, Math.cos(this.yaw)).multiplyScalar(0.6);
      for (let i = 0; i < 4; i++) this.fumaca.emitir(boca, frente.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.2, 0, (Math.random() - 0.5) * 0.2)), { vida: 1.8 + Math.random(), tam0: 0.08, tam1: 0.7, op: 0.5 });
    }
  }

  /** Ponto acima da cabeça (para nome e balão). */
  topo(out: THREE.Vector3): THREE.Vector3 {
    if (this.carona) return out.copy(this.carona.pos).add(new THREE.Vector3(0, 0.7, 0));
    if (this.caido) return this.char.partes.cabeca.getWorldPosition(out).add(new THREE.Vector3(0, 0.55, 0));
    return out.copy(this.posicao).add(new THREE.Vector3(0, 2.0, 0));
  }

  destruir(): void {
    this.scene.remove(this.char.grupo);
    this.fisica.world.removeRigidBody(this.body);
  }
}
