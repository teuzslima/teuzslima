import * as THREE from 'three';

interface Particula {
  s: THREE.Sprite;
  vel: THREE.Vector3;
  vida: number;
  total: number;
  tam0: number;
  tam1: number;
  op: number;
}

let textura: THREE.Texture | null = null;
function tex(): THREE.Texture {
  if (textura) return textura;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(235,235,245,0.6)');
  grd.addColorStop(0.5, 'rgba(220,220,235,0.25)');
  grd.addColorStop(1, 'rgba(220,220,235,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  textura = new THREE.CanvasTexture(c);
  return textura;
}

/** Pool de partículas de fumaça (cigarro, baforada, churrasquinho). */
export class Fumaca {
  private livres: Particula[] = [];
  private ativas: Particula[] = [];

  constructor(scene: THREE.Scene, max = 120) {
    for (let i = 0; i < max; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(), transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false;
      scene.add(s);
      this.livres.push({ s, vel: new THREE.Vector3(), vida: 0, total: 1, tam0: 0.1, tam1: 0.5, op: 0.5 });
    }
  }

  emitir(pos: THREE.Vector3, vel: THREE.Vector3, opts: { vida?: number; tam0?: number; tam1?: number; op?: number } = {}): void {
    const p = this.livres.pop();
    if (!p) return;
    p.s.position.copy(pos);
    p.vel.copy(vel);
    p.total = p.vida = opts.vida ?? 2;
    p.tam0 = opts.tam0 ?? 0.06;
    p.tam1 = opts.tam1 ?? 0.5;
    p.op = opts.op ?? 0.45;
    p.s.visible = true;
    this.ativas.push(p);
  }

  update(dt: number): void {
    for (let i = this.ativas.length - 1; i >= 0; i--) {
      const p = this.ativas[i];
      p.vida -= dt;
      if (p.vida <= 0) {
        p.s.visible = false;
        this.ativas.splice(i, 1);
        this.livres.push(p);
        continue;
      }
      const u = 1 - p.vida / p.total;
      p.vel.multiplyScalar(1 - dt * 1.5);
      p.vel.y += dt * 0.25; // fumaça sobe
      p.s.position.addScaledVector(p.vel, dt);
      p.s.scale.setScalar(p.tam0 + (p.tam1 - p.tam0) * u);
      (p.s.material as THREE.SpriteMaterial).opacity = p.op * (1 - u) * Math.min(1, u * 8);
    }
  }
}
