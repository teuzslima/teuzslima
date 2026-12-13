import * as THREE from 'three';
import { CACAPAS, MESA, lerQuadro, type Bolas, type EventoSinuca, type MesaId } from '@boteco/shared';

const CORES = ['#fffdf5', '#f5c518', '#1f5fbf', '#d62828', '#6a3fb5', '#f77f00', '#2b9348', '#7a1c1c', '#111111'];

/** Textura de uma bola: cor (lisa) ou faixa (listrada) e o número em dois lados. */
function texturaBola(n: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  const cor = n === 0 ? CORES[0] : n <= 8 ? CORES[n] : CORES[n - 8];
  if (n >= 9) {
    g.fillStyle = '#fffdf5';
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = cor;
    g.fillRect(0, 34, 256, 60);
  } else {
    g.fillStyle = cor;
    g.fillRect(0, 0, 256, 128);
  }
  if (n === 0) {
    // pontinho vermelho para ver a branca girar
    g.fillStyle = '#e03131';
    for (const x of [64, 192]) {
      g.beginPath();
      g.arc(x, 64, 7, 0, Math.PI * 2);
      g.fill();
    }
  } else {
    for (const x of [64, 192]) {
      g.fillStyle = '#fffdf5';
      g.beginPath();
      g.ellipse(x, 64, 19, 24, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#111';
      g.font = `800 ${n >= 10 ? 22 : 28}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(n), x, 66);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

let texturas: THREE.CanvasTexture[] | null = null;

/**
 * Tabelas de borracha, moldura de madeira, as 6 caçapas e os diamantes de mira.
 * No espaço da mesa: x ao longo do comprimento, z na largura, y = 0 no centro das bolas (o pano fica em −raio).
 */
function acabamento(corMadeira: string): THREE.Group {
  const g = new THREE.Group();
  const pano = -MESA.raio;
  const C = MESA.comp / 2;
  const L = MESA.larg / 2;
  const borracha = new THREE.MeshStandardMaterial({ color: '#17663a', roughness: 0.9 });
  const madeira = new THREE.MeshStandardMaterial({ color: corMadeira, roughness: 0.45 });
  const preto = new THREE.MeshStandardMaterial({ color: '#050505', roughness: 1 });
  const couro = new THREE.MeshStandardMaterial({ color: '#2a1a10', roughness: 0.6, metalness: 0.2 });
  const marfim = new THREE.MeshStandardMaterial({ color: '#f4ecd2', roughness: 0.4 });
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    b.castShadow = b.receiveShadow = true;
    g.add(b);
  };
  const hT = 0.042; // altura da tabela acima do pano (um pouco mais que o raio da bola)
  const eT = 0.045; // espessura da tabela
  const vao = 0.085; // folga da boca da caçapa
  // tabelas compridas (duas de cada lado, cortadas na caçapa do meio)
  for (const sz of [-1, 1])
    for (const sx of [-1, 1]) {
      const x0 = sx < 0 ? -C + vao : vao * 0.8;
      const x1 = sx < 0 ? -vao * 0.8 : C - vao;
      box(x1 - x0, hT, eT, borracha, (x0 + x1) / 2, pano + hT / 2, sz * (L + eT / 2));
    }
  // tabelas das cabeceiras
  for (const sx of [-1, 1]) box(eT, hT, 2 * (L - vao), borracha, sx * (C + eT / 2), pano + hT / 2, 0);
  // moldura de madeira por fora das tabelas
  const lM = 0.13;
  const hM = hT + 0.012;
  for (const sz of [-1, 1]) box(2 * (C + eT + lM), hM, lM, madeira, 0, pano + hM / 2, sz * (L + eT + lM / 2));
  for (const sx of [-1, 1]) box(lM, hM, 2 * (L + eT), madeira, sx * (C + eT + lM / 2), pano + hM / 2, 0);
  // caçapas: boca preta funda + aro de couro por cima da moldura
  const rBoca = MESA.cacapa + 0.006;
  for (const [cx, cz] of CACAPAS) {
    const boca = new THREE.Mesh(new THREE.CylinderGeometry(rBoca, rBoca * 0.85, hM + 0.06, 20), preto);
    boca.position.set(cx, pano + hM / 2 - 0.03 + 0.001, cz);
    g.add(boca);
    const aro = new THREE.Mesh(new THREE.TorusGeometry(rBoca + 0.008, 0.012, 8, 24), couro);
    aro.rotation.x = Math.PI / 2;
    aro.position.set(cx, pano + hM + 0.002, cz);
    aro.castShadow = true;
    g.add(aro);
    // rede/cesto embaixo da mesa
    const cesto = new THREE.Mesh(new THREE.SphereGeometry(rBoca * 0.95, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), couro);
    cesto.position.set(cx, pano - 0.07, cz);
    g.add(cesto);
  }
  // diamantes de mira na moldura
  const dGeo = new THREE.CircleGeometry(0.011, 4);
  const yD = pano + hM + 0.001;
  const dia = (x: number, z: number) => {
    const d = new THREE.Mesh(dGeo, marfim);
    d.rotation.x = -Math.PI / 2;
    d.position.set(x, yD, z);
    g.add(d);
  };
  const zM = L + eT + lM / 2;
  const xM = C + eT + lM / 2;
  for (const k of [1, 2, 3, 5, 6, 7]) for (const sz of [-1, 1]) dia(-C + (k * 2 * C) / 8, sz * zM);
  for (const k of [1, 2, 3]) for (const sx of [-1, 1]) dia(sx * xM, -L + (k * 2 * L) / 4);
  return g;
}

/**
 * Bolas, taco e mira de uma mesa. Coordenadas da mesa (x ao longo do comprimento, z na largura)
 * viram mundo somando o centro da mesa (a mesa fica alinhada com o eixo X).
 */
export class MesaSinuca3D {
  readonly grupo = new THREE.Group();
  readonly bolas: THREE.Mesh[] = [];
  /** Centro do pano, na altura do centro das bolas. */
  readonly centro: THREE.Vector3;
  private taco: THREE.Group;
  private mira: THREE.Line;
  private miraObj: THREE.Line;
  private fantasma: THREE.Mesh;
  private anim: { quadros: number[][]; eventos: EventoSinuca[]; t: number; ev: number; fim: () => void } | null = null;
  private ultimo: Bolas = [];
  /** Bolas que acabaram de cair: escorregam até a boca da caçapa e afundam. */
  private caindo = new Map<number, { x: number; z: number; cx: number; cz: number; t: number }>();
  /** Som de um evento (o Game decide o volume pela distância). */
  aoSom: (tipo: EventoSinuca['tipo'], forca: number, pos: THREE.Vector3) => void = () => {};

  constructor(
    readonly id: MesaId,
    x: number,
    yPano: number,
    z: number,
    scene: THREE.Scene,
  ) {
    this.centro = new THREE.Vector3(x, yPano + MESA.raio, z);
    this.grupo.position.copy(this.centro);
    scene.add(this.grupo);
    texturas ??= Array.from({ length: 16 }, (_, i) => texturaBola(i));
    const geo = new THREE.SphereGeometry(MESA.raio, 20, 14);
    for (let i = 0; i < 16; i++) {
      const b = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: texturas[i], roughness: 0.18, metalness: 0.05 }));
      b.castShadow = true;
      // vira o número para cima, cada bola de um jeito
      b.rotation.set(Math.PI / 2 + i * 0.7, i * 1.3, 0);
      this.grupo.add(b);
      this.bolas.push(b);
    }
    this.grupo.add(acabamento(id === 'xe' ? '#e8590c' : '#6b3e26'));
    // taco: madeira clara com ponteira azul e cabo escuro
    this.taco = new THREE.Group();
    const corpo = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.014, 1.45, 10), new THREE.MeshStandardMaterial({ color: '#d9a066', roughness: 0.5 }));
    corpo.rotation.z = Math.PI / 2;
    corpo.position.x = -0.725;
    const cabo = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.016, 0.5, 10), new THREE.MeshStandardMaterial({ color: '#3b2314', roughness: 0.6 }));
    cabo.rotation.z = Math.PI / 2;
    cabo.position.x = -1.2;
    const ponta = new THREE.Mesh(new THREE.CylinderGeometry(0.0068, 0.0068, 0.012, 10), new THREE.MeshStandardMaterial({ color: '#3b6fd4', roughness: 0.9 }));
    ponta.rotation.z = Math.PI / 2;
    ponta.position.x = -0.006;
    this.taco.add(corpo, cabo, ponta);
    this.taco.visible = false;
    this.grupo.add(this.taco);
    // linha de mira, bola fantasma e para onde a bola acertada vai
    const lm = new THREE.LineDashedMaterial({ color: '#ffffff', dashSize: 0.03, gapSize: 0.02, transparent: true, opacity: 0.8 });
    this.mira = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]), lm);
    this.miraObj = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]), new THREE.LineBasicMaterial({ color: '#ffd43b', transparent: true, opacity: 0.8 }));
    this.fantasma = new THREE.Mesh(new THREE.RingGeometry(MESA.raio * 0.85, MESA.raio, 24), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
    this.fantasma.rotation.x = -Math.PI / 2;
    for (const o of [this.mira, this.miraObj, this.fantasma]) {
      o.visible = false;
      o.renderOrder = 5;
      this.grupo.add(o);
    }
  }

  get animando(): boolean {
    return this.anim !== null;
  }

  /** Mundo de um ponto da mesa (centro da bola). */
  mundo(x: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(this.centro.x + x, this.centro.y, this.centro.z + z);
  }

  /** Põe as bolas onde estão (sem animar). */
  mostrar(b: Bolas): void {
    if (this.anim) return;
    this.posicionar(b, 0);
  }

  private posicionar(b: Bolas, dt: number): void {
    for (let i = 0; i < 16; i++) {
      const m = this.bolas[i];
      const p = b[i];
      const antes = this.ultimo[i];
      if (!p) {
        if (antes && dt > 0 && !this.caindo.has(i)) {
          // vai para a caçapa mais perto
          let melhor = CACAPAS[0];
          for (const c of CACAPAS) if (Math.hypot(c[0] - antes[0], c[1] - antes[1]) < Math.hypot(melhor[0] - antes[0], melhor[1] - antes[1])) melhor = c;
          this.caindo.set(i, { x: antes[0], z: antes[1], cx: melhor[0], cz: melhor[1], t: 0 });
        }
        m.visible = this.caindo.has(i);
        continue;
      }
      this.caindo.delete(i);
      m.visible = true;
      if (antes && dt > 0) {
        // rola: gira em volta do eixo perpendicular ao movimento
        const dx = p[0] - antes[0];
        const dz = p[1] - antes[1];
        const d = Math.hypot(dx, dz);
        if (d > 1e-5 && d < 0.5) {
          const eixo = new THREE.Vector3(dz / d, 0, -dx / d);
          m.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(eixo, d / MESA.raio));
        }
      }
      m.position.set(p[0], 0, p[1]);
    }
    this.ultimo = b.map((p) => (p ? [p[0], p[1]] : null));
  }

  /** Anima a trajetória que veio do servidor (ou da simulação local). */
  animar(quadros: number[][], eventos: EventoSinuca[], fim: () => void = () => {}): void {
    this.esconderMira();
    if (this.anim) this.anim.fim();
    this.anim = { quadros, eventos, t: 0, ev: 0, fim };
    this.posicionar(lerQuadro(quadros[0]), 0);
  }

  update(dt: number): void {
    for (const [i, c] of this.caindo) {
      c.t += dt;
      const m = this.bolas[i];
      const k = Math.min(1, c.t / 0.12);
      m.position.set(c.x + (c.cx - c.x) * k, -Math.max(0, c.t - 0.08) * 0.9, c.z + (c.cz - c.z) * k);
      if (c.t > 0.35) {
        m.visible = false;
        this.caindo.delete(i);
      }
    }
    const a = this.anim;
    if (!a) return;
    a.t += dt;
    const f = a.t * MESA.qps;
    const i = Math.floor(f);
    while (a.ev < a.eventos.length && a.eventos[a.ev].q <= f) {
      const e = a.eventos[a.ev++];
      const q = lerQuadro(a.quadros[Math.min(e.q, a.quadros.length - 1)]);
      const p = q.find((b) => b) ?? [0, 0];
      this.aoSom(e.tipo, e.f, this.mundo(p[0], p[1]));
    }
    if (i >= a.quadros.length - 1) {
      this.posicionar(lerQuadro(a.quadros[a.quadros.length - 1]), dt);
      this.anim = null;
      a.fim();
      return;
    }
    const q0 = lerQuadro(a.quadros[i]);
    const q1 = lerQuadro(a.quadros[i + 1]);
    const k = f - i;
    this.posicionar(
      q0.map((p, n) => (p && q1[n] ? [p[0] + (q1[n]![0] - p[0]) * k, p[1] + (q1[n]![1] - p[1]) * k] : q1[n] ? p : null)),
      dt,
    );
  }

  /**
   * Mostra o taco e a mira: `ang` no plano da mesa, `puxada` 0..1 (força carregando).
   * A linha vai até a primeira bola (bola fantasma) ou até a tabela.
   */
  mirar(bolas: Bolas, ang: number, puxada: number): void {
    const b0 = bolas[0];
    if (!b0) return this.esconderMira();
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    // taco atrás da branca, um pouco inclinado
    this.taco.visible = true;
    this.taco.position.set(b0[0] - dx * (MESA.raio + 0.01 + puxada * 0.22), 0.012, b0[1] - dz * (MESA.raio + 0.01 + puxada * 0.22));
    this.taco.rotation.set(0, -ang, -0.07);
    // raio até a primeira bola
    const R2 = 2 * MESA.raio;
    let melhor = Infinity;
    let alvo = -1;
    for (let i = 1; i < 16; i++) {
      const p = bolas[i];
      if (!p) continue;
      const ox = p[0] - b0[0];
      const oz = p[1] - b0[1];
      const t = ox * dx + oz * dz;
      if (t <= 0) continue;
      const perp2 = ox * ox + oz * oz - t * t;
      if (perp2 > R2 * R2) continue;
      const tt = t - Math.sqrt(R2 * R2 - perp2);
      if (tt < melhor) {
        melhor = tt;
        alvo = i;
      }
    }
    // tabela
    const hx = MESA.comp / 2 - MESA.raio;
    const hz = MESA.larg / 2 - MESA.raio;
    const tx = dx > 0 ? (hx - b0[0]) / dx : dx < 0 ? (-hx - b0[0]) / dx : Infinity;
    const tz = dz > 0 ? (hz - b0[1]) / dz : dz < 0 ? (-hz - b0[1]) / dz : Infinity;
    const tTabela = Math.min(tx, tz);
    const t = Math.min(melhor, tTabela);
    const gx = b0[0] + dx * t;
    const gz = b0[1] + dz * t;
    const pts = this.mira.geometry.attributes.position as THREE.BufferAttribute;
    pts.setXYZ(0, b0[0], 0, b0[1]);
    pts.setXYZ(1, gx, 0, gz);
    pts.needsUpdate = true;
    this.mira.geometry.computeBoundingSphere();
    this.mira.computeLineDistances();
    this.mira.visible = true;
    this.fantasma.visible = true;
    this.fantasma.position.set(gx, 0.001, gz);
    if (alvo >= 0 && melhor <= tTabela) {
      const p = bolas[alvo]!;
      const nx = p[0] - gx;
      const nz = p[1] - gz;
      const n = Math.hypot(nx, nz) || 1;
      const po = this.miraObj.geometry.attributes.position as THREE.BufferAttribute;
      po.setXYZ(0, p[0], 0, p[1]);
      po.setXYZ(1, p[0] + (nx / n) * 0.25, 0, p[1] + (nz / n) * 0.25);
      po.needsUpdate = true;
      this.miraObj.geometry.computeBoundingSphere();
      this.miraObj.visible = true;
    } else this.miraObj.visible = false;
  }

  esconderMira(): void {
    this.taco.visible = this.mira.visible = this.miraObj.visible = this.fantasma.visible = false;
  }
}
