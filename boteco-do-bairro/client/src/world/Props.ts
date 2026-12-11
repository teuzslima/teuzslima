import * as THREE from 'three';
import { GROUP, groups, shouldBreak, type PropSpawn, type TipoProp } from '@boteco/shared';
import { RAPIER, type Physics } from '../physics/Physics';
import { mat, caixa, type AssetRegistry } from '../assets/AssetRegistry';
import { tocar } from '../audio/Sfx';
import { mesclarEstaticos } from '../render/merge';

interface Prop {
  tipo: TipoProp;
  body: RAPIER.RigidBody;
  /** Visual individual (só quando há .glb para o tipo); senão usa instância. */
  visual: THREE.Object3D | null;
  idx: number;
  velAntes: { x: number; y: number; z: number };
  vivo: boolean;
}

/** Todas as cópias de um tipo de prop desenhadas com InstancedMesh (1 draw call por material). */
interface Lote {
  malhas: THREE.InstancedMesh[];
  usados: number;
  sujo: boolean;
}

interface Caco {
  body: RAPIER.RigidBody;
  mesh: THREE.Mesh;
  vida: number;
}

/** Definição física de cada tipo: colisores compostos (sempre simples, nunca do .glb). */
type Forma = { tipo: 'caixa'; h: [number, number, number]; c: [number, number, number] } | { tipo: 'cilindro'; meia: number; r: number; c: [number, number, number] } | { tipo: 'cone'; meia: number; r: number; c: [number, number, number] };

const FISICA: Record<TipoProp, { massa: number; formas: Forma[]; atrito?: number; quica?: number }> = {
  garrafa: { massa: 0.45, formas: [{ tipo: 'cilindro', meia: 0.12, r: 0.04, c: [0, 0.12, 0] }], quica: 0.2 },
  cone: {
    massa: 1.8,
    formas: [
      { tipo: 'caixa', h: [0.2, 0.02, 0.2], c: [0, 0.02, 0] },
      { tipo: 'cone', meia: 0.3, r: 0.16, c: [0, 0.34, 0] },
    ],
  },
  cadeira_plastico: {
    massa: 2.5,
    formas: [
      { tipo: 'caixa', h: [0.22, 0.03, 0.22], c: [0, 0.45, 0] },
      { tipo: 'caixa', h: [0.22, 0.2, 0.03], c: [0, 0.68, -0.2] },
      { tipo: 'caixa', h: [0.2, 0.21, 0.2], c: [0, 0.21, 0] },
    ],
  },
  mesa_plastico: {
    massa: 5,
    formas: [
      { tipo: 'caixa', h: [0.4, 0.025, 0.4], c: [0, 0.73, 0] },
      { tipo: 'caixa', h: [0.3, 0.35, 0.3], c: [0, 0.35, 0] },
    ],
  },
  caixa_cerveja: { massa: 9, formas: [{ tipo: 'caixa', h: [0.2, 0.15, 0.15], c: [0, 0.15, 0] }] },
  lixeira: { massa: 6, formas: [{ tipo: 'cilindro', meia: 0.4, r: 0.26, c: [0, 0.4, 0] }] },
  viatura: {
    massa: 900,
    atrito: 0.9,
    formas: [
      { tipo: 'caixa', h: [0.9, 0.38, 2.1], c: [0, 0.6, 0] },
      { tipo: 'caixa', h: [0.8, 0.32, 1.1], c: [0, 1.3, -0.15] },
    ],
  },
};

/** Placeholders procedurais de cada prop (trocáveis por .glb, ver ASSETS.md). */
function placeholder(tipo: TipoProp): THREE.Object3D {
  const g = new THREE.Group();
  switch (tipo) {
    case 'garrafa': {
      const vidro = new THREE.MeshStandardMaterial({ color: '#2f7d32', roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.88 });
      const corpo = new THREE.Mesh(GEO.garrafaCorpo, vidro);
      corpo.position.y = 0.08;
      const gargalo = new THREE.Mesh(GEO.garrafaGargalo, vidro);
      gargalo.position.y = 0.2;
      const rotulo = new THREE.Mesh(GEO.garrafaRotulo, mat('#f1e3b3'));
      rotulo.position.y = 0.08;
      g.add(corpo, gargalo, rotulo);
      break;
    }
    case 'cone': {
      const laranja = mat('#ff6a1a', { rough: 0.5 });
      const base = caixa(0.4, 0.04, 0.4, laranja, 0, 0.02, 0);
      const corpo = new THREE.Mesh(GEO.cone, laranja);
      corpo.position.y = 0.34;
      const faixa = new THREE.Mesh(GEO.coneFaixa, mat('#f8f9fa', { emissive: '#ffffff', emissiveIntensity: 0.25 }));
      faixa.position.y = 0.36;
      g.add(base, corpo, faixa);
      break;
    }
    case 'cadeira_plastico': {
      const m = mat('#f7c600', { rough: 0.4 }); // amarela, a cadeira oficial do boteco
      g.add(caixa(0.46, 0.05, 0.46, m, 0, 0.45, 0), caixa(0.46, 0.4, 0.04, m, 0, 0.68, -0.21));
      for (const [x, z] of [
        [0.19, 0.19],
        [-0.19, 0.19],
        [0.19, -0.19],
        [-0.19, -0.19],
      ])
        g.add(caixa(0.05, 0.44, 0.05, m, x, 0.22, z));
      break;
    }
    case 'mesa_plastico': {
      const m = mat('#f7c600', { rough: 0.4 });
      g.add(caixa(0.82, 0.05, 0.82, m, 0, 0.73, 0));
      for (const [x, z] of [
        [0.34, 0.34],
        [-0.34, 0.34],
        [0.34, -0.34],
        [-0.34, -0.34],
      ])
        g.add(caixa(0.06, 0.7, 0.06, m, x, 0.35, z));
      // logo de cervejaria fictícia
      const logo = caixa(0.3, 0.01, 0.3, mat('#d62828'), 0, 0.76, 0);
      g.add(logo);
      break;
    }
    case 'caixa_cerveja': {
      g.add(caixa(0.4, 0.3, 0.3, mat('#d62828', { rough: 0.5 }), 0, 0.15, 0));
      g.add(caixa(0.41, 0.06, 0.31, mat('#ffd43b'), 0, 0.22, 0));
      // tampinhas das garrafas aparecendo
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) g.add(caixa(0.06, 0.04, 0.06, mat('#c9a227', { metal: 0.6, rough: 0.3 }), -0.15 + i * 0.1, 0.31, -0.1 + j * 0.1));
      break;
    }
    case 'lixeira': {
      const corpo = new THREE.Mesh(GEO.lixeira, mat('#2b8a3e', { rough: 0.5 }));
      corpo.position.y = 0.4;
      corpo.castShadow = true;
      const tampa = new THREE.Mesh(GEO.lixeiraTampa, mat('#237032'));
      tampa.position.y = 0.82;
      g.add(corpo, tampa);
      break;
    }
    case 'viatura': {
      const branco = mat('#f1f3f5', { rough: 0.35, metal: 0.2 });
      const azul = mat('#1f3a68', { rough: 0.4 });
      g.add(caixa(1.8, 0.76, 4.2, branco, 0, 0.6, 0));
      g.add(caixa(1.82, 0.22, 4.22, azul, 0, 0.62, 0)); // faixa azul (fictícia, sem brasão)
      g.add(caixa(1.6, 0.64, 2.2, mat('#2a2f3a', { rough: 0.1, metal: 0.4 }), 0, 1.3, -0.15));
      g.add(caixa(1.62, 0.08, 2.0, branco, 0, 1.64, -0.15));
      // giroflex
      g.add(caixa(0.4, 0.12, 0.22, mat('#ff3b3b', { emissive: '#ff2020', emissiveIntensity: 2.5 }), -0.25, 1.74, -0.15));
      g.add(caixa(0.4, 0.12, 0.22, mat('#3b7bff', { emissive: '#2060ff', emissiveIntensity: 2.5 }), 0.25, 1.74, -0.15));
      for (const [x, z] of [
        [0.88, 1.35],
        [-0.88, 1.35],
        [0.88, -1.35],
        [-0.88, -1.35],
      ]) {
        const roda = new THREE.Mesh(GEO.roda, mat('#16161a', { rough: 0.9 }));
        roda.rotation.z = Math.PI / 2;
        roda.position.set(x, 0.32, z);
        roda.castShadow = true;
        g.add(roda);
      }
      // faróis
      g.add(caixa(0.4, 0.14, 0.04, mat('#fff7d6', { emissive: '#fff2c0', emissiveIntensity: 1.5 }), 0.55, 0.75, 2.11));
      g.add(caixa(0.4, 0.14, 0.04, mat('#fff7d6', { emissive: '#fff2c0', emissiveIntensity: 1.5 }), -0.55, 0.75, 2.11));
      break;
    }
  }
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
  });
  mesclarEstaticos(g);
  return g;
}

const GEO = {
  garrafaCorpo: new THREE.CylinderGeometry(0.038, 0.04, 0.16, 12),
  garrafaGargalo: new THREE.CylinderGeometry(0.014, 0.032, 0.1, 10),
  garrafaRotulo: new THREE.CylinderGeometry(0.041, 0.041, 0.07, 12),
  cone: new THREE.ConeGeometry(0.16, 0.6, 16),
  coneFaixa: new THREE.CylinderGeometry(0.095, 0.115, 0.08, 16),
  lixeira: new THREE.CylinderGeometry(0.26, 0.23, 0.8, 16),
  lixeiraTampa: new THREE.CylinderGeometry(0.28, 0.28, 0.06, 16),
  roda: new THREE.CylinderGeometry(0.32, 0.32, 0.22, 16),
  caco: new THREE.TetrahedronGeometry(0.035),
};

const ID_VISUAL: Record<TipoProp, string> = {
  garrafa: 'garrafa',
  cone: 'cone',
  cadeira_plastico: 'cadeira_plastico',
  mesa_plastico: 'mesa_plastico',
  caixa_cerveja: 'caixa_cerveja',
  lixeira: 'lixeira',
  viatura: 'viatura',
};

/** Todos os objetos físicos soltos do bairro. */
export class Props {
  private lista: Prop[] = [];
  private cacos: Caco[] = [];
  private matCaco = new THREE.MeshStandardMaterial({ color: '#3fa34d', roughness: 0.1, transparent: true, opacity: 0.85 });
  private _q = new THREE.Quaternion();
  private _e = new THREE.Euler();
  private _m = new THREE.Matrix4();
  private _p = new THREE.Vector3();
  private _um = new THREE.Vector3(1, 1, 1);
  private static ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  private lotes = new Map<TipoProp, Lote>();

  constructor(
    private fisica: Physics,
    private scene: THREE.Scene,
    private assets: AssetRegistry,
    private ouvinte: () => THREE.Vector3,
  ) {}

  /** Cria todos os props de uma vez (para dimensionar as instâncias). */
  criarTodos(lista: PropSpawn[]): void {
    const contagem = new Map<TipoProp, number>();
    for (const s of lista) contagem.set(s.tipo, (contagem.get(s.tipo) ?? 0) + 1);
    for (const [tipo, n] of contagem) {
      if (this.assets.tem(ID_VISUAL[tipo])) continue;
      const modelo = placeholder(tipo);
      const malhas: THREE.InstancedMesh[] = [];
      modelo.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const im = new THREE.InstancedMesh(m.geometry, m.material, n + 8);
        im.castShadow = true;
        im.receiveShadow = true;
        im.frustumCulled = false; // as instâncias se movem; a esfera de culling ficaria velha
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        for (let i = 0; i < n + 8; i++) im.setMatrixAt(i, Props.ZERO);
        this.scene.add(im);
        malhas.push(im);
      });
      this.lotes.set(tipo, { malhas, usados: 0, sujo: true });
    }
    for (const s of lista) this.criar(s);
  }

  criar(s: PropSpawn): void {
    const def = FISICA[s.tipo];
    this._e.set(0, s.rotY, 0);
    let y = s.y;
    if (s.tombado === 'lado') {
      this._e.set(0, s.rotY, Math.PI / 2, 'YXZ');
      y += 0.95;
    } else if (s.tombado === 'capotado') {
      this._e.set(0, s.rotY, Math.PI, 'YXZ');
      y += 1.7;
    }
    this._q.setFromEuler(this._e);
    const body = this.fisica.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(s.x, y + 0.005, s.z)
        .setRotation({ x: this._q.x, y: this._q.y, z: this._q.z, w: this._q.w })
        .setLinearDamping(0.1)
        .setAngularDamping(0.3)
        .setCanSleep(true)
        .setCcdEnabled(s.tipo === 'garrafa'),
    );
    const massaPorForma = def.massa / def.formas.length;
    for (const f of def.formas) {
      let d: RAPIER.ColliderDesc;
      if (f.tipo === 'caixa') d = RAPIER.ColliderDesc.cuboid(...f.h);
      else if (f.tipo === 'cilindro') d = RAPIER.ColliderDesc.cylinder(f.meia, f.r);
      else d = RAPIER.ColliderDesc.cone(f.meia, f.r);
      d.setTranslation(...f.c)
        .setMass(massaPorForma)
        .setFriction(def.atrito ?? 0.6)
        .setRestitution(def.quica ?? 0.1)
        .setCollisionGroups(groups(GROUP.PROP, 0xffff));
      this.fisica.world.createCollider(d, body);
    }
    body.sleep();
    const lote = this.lotes.get(s.tipo);
    let visual: THREE.Object3D | null = null;
    let idx = -1;
    if (lote && lote.usados < lote.malhas[0].count) {
      idx = lote.usados++;
    } else {
      visual = this.assets.visual(ID_VISUAL[s.tipo], () => placeholder(s.tipo));
      this.scene.add(visual);
    }
    const prop: Prop = { tipo: s.tipo, body, visual, idx, velAntes: { x: 0, y: 0, z: 0 }, vivo: true };
    this.sincronizar(prop);
    this.lista.push(prop);
  }

  /** Depois de cada passo de física: detecta garrafas quebrando. */
  fixedUpdate(): void {
    for (const p of this.lista) {
      if (!p.vivo || p.tipo !== 'garrafa' || p.body.isSleeping()) continue;
      const v = p.body.linvel();
      if (shouldBreak(p.velAntes, v)) this.quebrar(p);
      else p.velAntes = { x: v.x, y: v.y, z: v.z };
    }
  }

  update(dt: number): void {
    for (const p of this.lista) if (p.vivo && !p.body.isSleeping()) this.sincronizar(p);
    for (const l of this.lotes.values())
      if (l.sujo) {
        for (const m of l.malhas) m.instanceMatrix.needsUpdate = true;
        l.sujo = false;
      }
    for (let i = this.cacos.length - 1; i >= 0; i--) {
      const c = this.cacos[i];
      c.vida -= dt;
      const t = c.body.translation();
      const r = c.body.rotation();
      c.mesh.position.set(t.x, t.y, t.z);
      c.mesh.quaternion.set(r.x, r.y, r.z, r.w);
      if (c.vida < 1) c.mesh.scale.setScalar(Math.max(0.01, c.vida));
      if (c.vida <= 0) {
        this.fisica.world.removeRigidBody(c.body);
        this.scene.remove(c.mesh);
        this.cacos.splice(i, 1);
      }
    }
    // limpa props mortos de vez em quando
    if (this.lista.length > 0 && this.lista.some((p) => !p.vivo)) this.lista = this.lista.filter((p) => p.vivo);
  }

  /** Empurrão do jogador: joga longe o que estiver na frente. */
  empurrar(origem: THREE.Vector3, dir: THREE.Vector3, alcance = 1.6): void {
    for (const p of this.lista) {
      if (!p.vivo) continue;
      const t = p.body.translation();
      const dx = t.x - origem.x;
      const dz = t.z - origem.z;
      const dist = Math.hypot(dx, dz);
      if (dist > alcance || Math.abs(t.y - origem.y) > 1.5) continue;
      if (dist > 0.01 && (dx * dir.x + dz * dir.z) / dist < 0.35) continue; // fora do cone de 70°
      const m = p.body.mass();
      const forca = Math.min(m, 30) * 5.5;
      p.body.applyImpulse({ x: dir.x * forca, y: forca * 0.35, z: dir.z * forca }, true);
      p.body.applyTorqueImpulse({ x: (Math.random() - 0.5) * m * 0.5, y: (Math.random() - 0.5) * m * 0.5, z: (Math.random() - 0.5) * m * 0.5 }, true);
    }
  }

  private sincronizar(p: Prop): void {
    const t = p.body.translation();
    const r = p.body.rotation();
    if (p.visual) {
      p.visual.position.set(t.x, t.y, t.z);
      p.visual.quaternion.set(r.x, r.y, r.z, r.w);
      return;
    }
    const lote = this.lotes.get(p.tipo)!;
    this._m.compose(this._p.set(t.x, t.y, t.z), this._q.set(r.x, r.y, r.z, r.w), this._um);
    for (const m of lote.malhas) m.setMatrixAt(p.idx, this._m);
    lote.sujo = true;
  }

  private quebrar(p: Prop): void {
    p.vivo = false;
    const t = p.body.translation();
    const v = p.body.linvel();
    this.fisica.world.removeRigidBody(p.body);
    if (p.visual) this.scene.remove(p.visual);
    else {
      const lote = this.lotes.get(p.tipo)!;
      for (const m of lote.malhas) m.setMatrixAt(p.idx, Props.ZERO);
      lote.sujo = true;
    }
    const dist = this.ouvinte().distanceTo(new THREE.Vector3(t.x, t.y, t.z));
    tocar('vidro', Math.max(0, 1 - dist / 30));
    for (let i = 0; i < 8; i++) {
      const body = this.fisica.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(t.x + (Math.random() - 0.5) * 0.1, t.y + 0.1 + Math.random() * 0.1, t.z + (Math.random() - 0.5) * 0.1)
          .setLinvel(v.x * 0.3 + (Math.random() - 0.5) * 3, 1 + Math.random() * 2.5, v.z * 0.3 + (Math.random() - 0.5) * 3)
          .setAngvel({ x: Math.random() * 20, y: Math.random() * 20, z: Math.random() * 20 }),
      );
      this.fisica.world.createCollider(RAPIER.ColliderDesc.ball(0.025).setMass(0.02).setCollisionGroups(groups(GROUP.DEBRIS, GROUP.WORLD | GROUP.FINO | GROUP.PROP)), body);
      const mesh = new THREE.Mesh(GEO.caco, this.matCaco);
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.cacos.push({ body, mesh, vida: 5 + Math.random() * 2 });
    }
  }

  get quantidade(): number {
    return this.lista.length;
  }
}
