import * as THREE from 'three';
import { GROUP, groups } from '@boteco/shared';
import { RAPIER, type Physics } from '../physics/Physics';
import { PARTES, PARTES_LISTA, ancoras, type Parte, type Pose } from './pose';

/**
 * Ragdoll de 6 corpos (tronco, cabeça, 2 braços, 2 pernas) ligados por juntas esféricas.
 * Criado a partir da pose atual (mundo) e destruído ao levantar.
 */
export class Ragdoll {
  readonly corpos = {} as Record<Parte, RAPIER.RigidBody>;
  private parado = 0;

  constructor(
    private fisica: Physics,
    inicio: Pose,
    vel: THREE.Vector3,
    giro: THREE.Vector3,
  ) {
    const w = fisica.world;
    for (const p of PARTES_LISTA) {
      const d = PARTES[p];
      const t = inicio[p];
      const membro = p !== 'tronco' && p !== 'cabeca';
      const body = w.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(t.pos.x, t.pos.y, t.pos.z)
          .setRotation({ x: t.quat.x, y: t.quat.y, z: t.quat.z, w: t.quat.w })
          .setLinvel(vel.x, vel.y, vel.z)
          .setAngvel({ x: giro.x, y: giro.y, z: giro.z })
          .setLinearDamping(0.15)
          .setAngularDamping(membro ? 1.6 : 0.8)
          .setCcdEnabled(true),
      );
      const forma = d.meiaAltura > 0 ? RAPIER.ColliderDesc.capsule(d.meiaAltura, d.raio) : RAPIER.ColliderDesc.ball(d.raio);
      w.createCollider(
        forma
          .setMass(d.massa)
          .setFriction(0.9)
          .setRestitution(0.15)
          // Partes do mesmo boneco não colidem entre si (as juntas se sobrepõem)
          .setCollisionGroups(groups(GROUP.RAGDOLL, GROUP.WORLD | GROUP.FINO | GROUP.PROP | GROUP.PLAYER)),
        body,
      );
      this.corpos[p] = body;
    }
    for (const p of PARTES_LISTA) {
      if (p === 'tronco') continue;
      const a = ancoras(p);
      w.createImpulseJoint(RAPIER.JointData.spherical(a.noTronco, a.naParte), this.corpos.tronco, this.corpos[p], true);
    }
  }

  /** Copia os corpos para as partes visuais (grupo do personagem na origem do mundo). */
  sincronizar(partes: Record<Parte, THREE.Object3D>): void {
    for (const p of PARTES_LISTA) {
      const b = this.corpos[p];
      const t = b.translation();
      const r = b.rotation();
      partes[p].position.set(t.x, t.y, t.z);
      partes[p].quaternion.set(r.x, r.y, r.z, r.w);
    }
  }

  /** Atualiza o tempo parado; retorna há quantos segundos o corpo está quieto. */
  quieto(dt: number): number {
    const v = this.corpos.tronco.linvel();
    const vel = Math.hypot(v.x, v.y, v.z);
    this.parado = vel < 0.35 ? this.parado + dt : 0;
    return this.parado;
  }

  posTronco(out = new THREE.Vector3()): THREE.Vector3 {
    const t = this.corpos.tronco.translation();
    return out.set(t.x, t.y, t.z);
  }

  /** Direção para onde o peito aponta, no plano XZ. */
  frenteTronco(): THREE.Vector3 {
    const r = this.corpos.tronco.rotation();
    const q = new THREE.Quaternion(r.x, r.y, r.z, r.w);
    // Se está deitado de barriga para cima/baixo, a "frente" útil é para onde a cabeça aponta.
    const cima = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const frente = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const d = Math.abs(cima.y) < 0.7 ? new THREE.Vector3(cima.x, 0, cima.z) : new THREE.Vector3(frente.x, 0, frente.z);
    if (d.lengthSq() < 1e-4) d.set(0, 0, 1);
    return d.normalize();
  }

  /** Empurra o ragdoll inteiro (ex.: alguém deu um empurrão em quem já está no chão). */
  impulso(i: THREE.Vector3): void {
    this.corpos.tronco.applyImpulse({ x: i.x, y: i.y, z: i.z }, true);
  }

  destruir(): void {
    for (const p of PARTES_LISTA) this.fisica.world.removeRigidBody(this.corpos[p]);
  }
}
