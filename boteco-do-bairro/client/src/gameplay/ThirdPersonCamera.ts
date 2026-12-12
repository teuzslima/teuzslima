import * as THREE from 'three';
import { cameraDistance } from '@boteco/shared';
import type { Physics } from '../physics/Physics';
import type { Input } from '../core/Input';

/** Câmera em terceira pessoa: mouse/analógico direito giram, roda dá zoom, recua ao bater em parede. */
export class ThirdPersonCamera {
  yaw = 0; // começa atrás do boneco, que nasce olhando para o bar (-Z)
  pitch = 0.32;
  private dist = 5.5;
  private distAtual = 5.5;
  private foco = new THREE.Vector3();
  private iniciou = false;
  sensibilidade = 0.0024;
  /** 0..1: a câmera balança como quem bebeu demais. */
  bebado = 0;
  private t = 0;

  constructor(
    private camera: THREE.PerspectiveCamera,
    private fisica: Physics,
  ) {}

  update(dt: number, input: Input, alvo: THREE.Vector3): void {
    const m = input.lerMouse();
    this.yaw -= m.dx * this.sensibilidade;
    this.pitch += m.dy * this.sensibilidade;
    this.yaw -= input.camX * dt;
    this.pitch += input.camY * dt;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -0.35, 1.25);
    this.dist = THREE.MathUtils.clamp(this.dist + m.roda * 0.6, 2.2, 11);

    if (!this.iniciou) {
      this.foco.copy(alvo);
      this.iniciou = true;
    } else {
      this.foco.lerp(alvo, 1 - Math.exp(-dt * 12));
    }

    const cp = Math.cos(this.pitch);
    const dir = new THREE.Vector3(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
    const hit = this.fisica.raycastCamera(this.foco.x, this.foco.y, this.foco.z, dir.x, dir.y, dir.z, this.dist);
    const d = cameraDistance(this.dist, hit);
    // aproxima rápido (para não atravessar parede) e afasta devagar
    this.distAtual = d < this.distAtual ? d : THREE.MathUtils.lerp(this.distAtual, d, 1 - Math.exp(-dt * 4));
    this.camera.position.copy(this.foco).addScaledVector(dir, this.distAtual);
    this.camera.lookAt(this.foco);
    this.t += dt;
    if (this.bebado > 0.01) {
      // balanço lento e meio enjoado (rola e pende um pouco)
      const b = this.bebado;
      this.camera.rotateZ(Math.sin(this.t * 0.8) * 0.09 * b + Math.sin(this.t * 1.9) * 0.025 * b);
      this.camera.rotateX(Math.sin(this.t * 0.6 + 1) * 0.04 * b);
    }
  }

  /**
   * Yaw usado pelo movimento: a convenção de moveVector é "yaw 0 = olhando para -Z".
   * A câmera em yaw Y fica em +dir e olha para -dir, então os dois coincidem.
   */
  get yawMovimento(): number {
    return this.yaw;
  }
}
