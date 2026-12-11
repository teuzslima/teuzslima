import RAPIER from '@dimforge/rapier3d-compat';
import { GRAVITY, GROUP, PHYSICS_STEP, groups } from '@boteco/shared';

export { RAPIER };

export async function initRapier(): Promise<void> {
  await RAPIER.init();
}

/** Envolve o mundo do Rapier com atalhos para o que o jogo mais usa. */
export class Physics {
  readonly world: RAPIER.World;

  constructor() {
    this.world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
    this.world.timestep = PHYSICS_STEP;
  }

  step(): void {
    this.world.step();
  }

  /** Caixa estática (paredes, calçadas, balcão). Centro + meias-medidas. */
  addStaticBox(cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, rotY = 0, fino = false): RAPIER.Collider {
    const desc = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
      .setTranslation(cx, cy, cz)
      .setCollisionGroups(groups(fino ? GROUP.FINO : GROUP.WORLD, 0xffff))
      .setFriction(0.8);
    if (rotY) desc.setRotation(quatY(rotY));
    return this.world.createCollider(desc);
  }

  addStaticCylinder(cx: number, cy: number, cz: number, halfH: number, r: number, fino = false): RAPIER.Collider {
    return this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(halfH, r).setTranslation(cx, cy, cz).setCollisionGroups(groups(fino ? GROUP.FINO : GROUP.WORLD, 0xffff)),
    );
  }

  /** Esfera que só segura a câmera (ex.: copa de árvore). Não interage com corpos. */
  addCameraBlocker(cx: number, cy: number, cz: number, r: number): RAPIER.Collider {
    return this.world.createCollider(RAPIER.ColliderDesc.ball(r).setTranslation(cx, cy, cz).setCollisionGroups(groups(GROUP.CAMERA, GROUP.CAMERA)));
  }

  /** Raio contra o cenário estático e os bloqueadores de câmera. Retorna a distância ou null. */
  raycastCamera(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number | null {
    const ray = new RAPIER.Ray({ x: ox, y: oy, z: oz }, { x: dx, y: dy, z: dz });
    const hit = this.world.castRay(ray, max, true, undefined, groups(0xffff, GROUP.WORLD | GROUP.CAMERA));
    return hit ? hit.timeOfImpact : null;
  }

  /** Raio só contra o cenário estático (chão, paredes). Retorna a distância ou null. */
  raycastWorld(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number | null {
    const ray = new RAPIER.Ray({ x: ox, y: oy, z: oz }, { x: dx, y: dy, z: dz });
    const hit = this.world.castRay(ray, max, true, undefined, groups(0xffff, GROUP.WORLD));
    return hit ? hit.timeOfImpact : null;
  }
}

export function quatY(a: number): RAPIER.Rotation {
  return { x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) };
}
