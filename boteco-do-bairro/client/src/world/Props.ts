import * as THREE from 'three';
import { GROUP, SALA, groups, shouldBreak, type PoseProp, type PropSpawn, type TipoProp } from '@boteco/shared';
import type { Rede } from '../net/Rede';
import { RAPIER, type Physics } from '../physics/Physics';
import type { AssetRegistry } from '../assets/AssetRegistry';
import * as M from './modelos';
import { tocar } from '../audio/Sfx';
import { mesclarEstaticos } from '../render/merge';

interface Prop {
  /** Id estável na sala: o índice em PROPS (o layout é o mesmo para todo mundo). */
  id: string;
  tipo: TipoProp;
  body: RAPIER.RigidBody;
  /** Visual individual (só quando há .glb para o tipo); senão usa instância. */
  visual: THREE.Object3D | null;
  idx: number;
  velAntes: { x: number; y: number; z: number };
  vivo: boolean;
  /** Eu estou simulando e transmitindo (posse pedida ao servidor). */
  meu: boolean;
  pedidoEm: number;
  /** Outro jogador simula: aqui ele vira cinemático e segue a pose recebida. */
  remoto: boolean;
  alvo: PoseProp | null;
  ultimoSeq: number;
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
  garrafa: { massa: 0.45, formas: [{ tipo: 'cilindro', meia: 0.127, r: 0.039, c: [0, 0.127, 0] }], quica: 0.2 },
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
      { tipo: 'caixa', h: [0.25, 0.03, 0.24], c: [0, 0.44, 0.02] },
      { tipo: 'caixa', h: [0.24, 0.18, 0.03], c: [0, 0.64, -0.24] },
      { tipo: 'caixa', h: [0.23, 0.2, 0.21], c: [0, 0.21, 0] },
      { tipo: 'caixa', h: [0.03, 0.03, 0.17], c: [0.28, 0.63, 0.04] },
      { tipo: 'caixa', h: [0.03, 0.03, 0.17], c: [-0.28, 0.63, 0.04] },
    ],
  },
  mesa_plastico: {
    massa: 5,
    formas: [
      { tipo: 'caixa', h: [0.4, 0.025, 0.4], c: [0, 0.73, 0] },
      { tipo: 'caixa', h: [0.3, 0.35, 0.3], c: [0, 0.35, 0] },
    ],
  },
  caixa_cerveja: { massa: 9, formas: [{ tipo: 'caixa', h: [0.21, 0.15, 0.155], c: [0, 0.15, 0] }] },
  lixeira: { massa: 6, formas: [{ tipo: 'cilindro', meia: 0.4, r: 0.26, c: [0, 0.4, 0] }] },
  viatura: {
    massa: 900,
    atrito: 0.9,
    formas: [
      { tipo: 'caixa', h: [0.89, 0.3, 2.07], c: [0, 0.62, 0] },
      { tipo: 'caixa', h: [0.8, 0.3, 1.07], c: [0, 1.15, -0.25] },
    ],
  },
};

/** Modelos procedurais de cada prop (trocáveis por .glb, ver ASSETS.md). */
const MODELOS: Record<TipoProp, () => THREE.Group> = {
  garrafa: M.garrafa,
  cone: M.cone,
  cadeira_plastico: M.cadeiraPlastico,
  mesa_plastico: M.mesaPlastico,
  caixa_cerveja: M.caixaCerveja,
  lixeira: M.lixeira,
  viatura: M.viatura,
};

function placeholder(tipo: TipoProp): THREE.Object3D {
  const g = MODELOS[tipo]();
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
  });
  mesclarEstaticos(g);
  return g;
}

const GEO = {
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
  private matCaco = new THREE.MeshStandardMaterial({ color: '#8a4a16', roughness: 0.1, transparent: true, opacity: 0.85 });
  private _q = new THREE.Quaternion();
  private _e = new THREE.Euler();
  private _m = new THREE.Matrix4();
  private _p = new THREE.Vector3();
  private _um = new THREE.Vector3(1, 1, 1);
  private static ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  private lotes = new Map<TipoProp, Lote>();
  private porId = new Map<string, Prop>();
  private proximoId = 0;
  private rede: Rede | null = null;
  private envioT = 0;
  private _q2 = new THREE.Quaternion();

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
    const prop: Prop = {
      id: String(this.proximoId++),
      tipo: s.tipo,
      body,
      visual,
      idx,
      velAntes: { x: 0, y: 0, z: 0 },
      vivo: true,
      meu: false,
      pedidoEm: 0,
      remoto: false,
      alvo: null,
      ultimoSeq: -1,
    };
    this.sincronizar(prop);
    this.lista.push(prop);
    this.porId.set(prop.id, prop);
  }

  /** Depois de cada passo de física: detecta garrafas quebrando. */
  fixedUpdate(): void {
    for (const p of this.lista) {
      if (!p.vivo || p.remoto || p.tipo !== 'garrafa' || p.body.isSleeping()) continue;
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
    if (!p.vivo) return;
    p.vivo = false;
    this.porId.delete(p.id);
    // quem quebrou avisa a sala (se for um prop remoto, o aviso veio de lá)
    if (this.rede && !p.remoto) this.rede.quebrarProp(p.id);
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

  // ───────────── multiplayer: posse de props ─────────────

  private pose(p: Prop): PoseProp {
    const t = p.body.translation();
    const r = p.body.rotation();
    const k = (n: number) => Math.round(n * 1e4) / 1e4;
    return [k(t.x), k(t.y), k(t.z), k(r.x), k(r.y), k(r.z), k(r.w)];
  }

  private virarRemoto(p: Prop): void {
    if (p.remoto) return;
    p.remoto = true;
    p.meu = false;
    p.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
  }

  private virarLocal(p: Prop, pose: PoseProp | null): void {
    if (p.remoto) {
      p.remoto = false;
      p.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    }
    if (pose) {
      p.body.setTranslation({ x: pose[0], y: pose[1], z: pose[2] }, false);
      p.body.setRotation({ x: pose[3], y: pose[4], z: pose[5], w: pose[6] }, false);
    }
    p.body.setLinvel({ x: 0, y: 0, z: 0 }, false);
    p.body.setAngvel({ x: 0, y: 0, z: 0 }, false);
    p.body.sleep();
    p.velAntes = { x: 0, y: 0, z: 0 };
    p.alvo = null;
    this.sincronizar(p);
  }

  /**
   * Uma vez por quadro, com sala: aplica o que os outros simulam, pede posse do que eu mexi
   * e transmite a pose dos meus props acordados.
   */
  sincronizarRede(rede: Rede, dt: number): void {
    this.rede = rede;
    const eu = rede.meuId;
    const agora = performance.now();

    rede.props.forEach((st, id) => {
      const p = this.porId.get(id);
      if (!p || !p.vivo) return;
      const pose: PoseProp = [st.x, st.y, st.z, st.qx, st.qy, st.qz, st.qw];
      if (st.quebrado) {
        p.remoto = true; // não reenviar a quebra
        this.quebrar(p);
        return;
      }
      if (st.dono === eu) {
        p.meu = true;
        if (p.remoto) {
          p.remoto = false;
          p.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
        }
      } else if (st.dono) {
        this.virarRemoto(p);
        p.alvo = pose;
      } else {
        // ninguém simula: fica parado onde o último dono largou
        if (p.meu && agora - p.pedidoEm < 1000) return; // meu pedido ainda está a caminho
        if (p.remoto || (!p.meu && st.seq !== p.ultimoSeq)) this.virarLocal(p, pose);
        p.meu = false;
      }
      p.ultimoSeq = st.seq;
    });

    this.envioT -= dt;
    const enviar = this.envioT <= 0;
    if (enviar) this.envioT = 1 / SALA.taxaProps;
    for (const p of this.lista) {
      if (!p.vivo) continue;
      if (p.remoto) {
        // segue a pose do dono, suavizado
        if (!p.alvo) continue;
        const k = 1 - Math.exp(-dt * 14);
        const t = p.body.translation();
        const r = p.body.rotation();
        const a = p.alvo;
        this._q.set(r.x, r.y, r.z, r.w).slerp(this._q2.set(a[3], a[4], a[5], a[6]), k);
        p.body.setNextKinematicTranslation({ x: t.x + (a[0] - t.x) * k, y: t.y + (a[1] - t.y) * k, z: t.z + (a[2] - t.z) * k });
        p.body.setNextKinematicRotation({ x: this._q.x, y: this._q.y, z: this._q.z, w: this._q.w });
        continue;
      }
      const acordado = !p.body.isSleeping();
      if (acordado && !p.meu) {
        // eu mexi (só a minha física acorda props locais): peço a posse
        p.meu = true;
        p.pedidoEm = agora;
        rede.pegarProp(p.id, this.pose(p));
      } else if (p.meu && enviar) {
        if (acordado) rede.poseProp(p.id, this.pose(p));
        else if (agora - p.pedidoEm > 300) {
          rede.soltarProp(p.id, this.pose(p));
          p.meu = false;
        }
      }
    }
  }

  /** Caiu a conexão: tudo volta a ser simulado localmente. */
  redeDesligada(): void {
    this.rede = null;
    for (const p of this.lista)
      if (p.vivo && p.remoto) {
        p.remoto = false;
        p.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      }
    for (const p of this.lista) p.meu = false;
  }

  get quantidade(): number {
    return this.lista.length;
  }
}
