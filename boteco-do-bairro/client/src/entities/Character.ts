import * as THREE from 'three';
import { PARTES, PARTES_LISTA, novaPose, type Parte, type Pose } from './pose';
import { mesclarEstaticos } from '../render/merge';

export interface Aparencia {
  pele: string;
  cabelo: string;
  estiloCabelo: 'curto' | 'black' | 'rabo' | 'careca';
  camisa: string;
  calca: string;
  tenis: string;
  chapeu: null | 'bone' | 'palha';
  oculos: boolean;
}

const PELES = ['#f6d3b3', '#e8b48a', '#c98c5e', '#a26a42', '#7a4a2c', '#5a3520'];
const CABELOS = ['#1d1410', '#3b2416', '#6b3f1f', '#c7923e', '#e5d08a', '#d94f70', '#4fa3d9'];
const CAMISAS = ['#ffd43b', '#4dabf7', '#ff6b6b', '#51cf66', '#ffffff', '#f783ac', '#ff922b', '#845ef7', '#1c7ed6'];
const CALCAS = ['#364fc7', '#212529', '#e9ecef', '#5c940d', '#a61e4d', '#495057'];
const TENIS = ['#ffffff', '#fa5252', '#212529', '#fab005', '#15aabf'];

export function aparenciaAleatoria(r: () => number = Math.random): Aparencia {
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  return {
    pele: pick(PELES),
    cabelo: pick(CABELOS),
    estiloCabelo: pick(['curto', 'curto', 'black', 'rabo', 'careca'] as const),
    camisa: pick(CAMISAS),
    calca: pick(CALCAS),
    tenis: pick(TENIS),
    chapeu: pick([null, null, null, 'bone', 'palha'] as const),
    oculos: r() < 0.3,
  };
}

const std = (c: string, rough = 0.5) => new THREE.MeshStandardMaterial({ color: c, roughness: rough });

function capsula(raio: number, meia: number, m: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(raio, meia * 2, 6, 14), m);
  mesh.castShadow = true;
  return mesh;
}
function esfera(r: number, m: THREE.Material, seg = 20): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)), m);
  mesh.castShadow = true;
  return mesh;
}

/**
 * Visual do boneco chibi estilo "vinil toy": cabeça grande, corpo de cápsula.
 * `grupo` fica nos pés do boneco; cada parte é filha direta com origem no próprio centro.
 * Para trocar por .glb (personagem_*.glb), basta substituir o conteúdo de cada parte.
 */
export class Character {
  readonly grupo = new THREE.Group();
  readonly partes = {} as Record<Parte, THREE.Object3D>;
  private blendDe: Pose | null = null;
  private blendT = 1;
  private readonly blendDur = 0.7;

  constructor(readonly aparencia: Aparencia) {
    const a = aparencia;
    const mPele = std(a.pele, 0.45);
    const mCamisa = std(a.camisa, 0.6);
    const mCalca = std(a.calca, 0.7);
    const mTenis = std(a.tenis, 0.4);
    const mCabelo = std(a.cabelo, 0.55);
    const mPreto = std('#15121a', 0.25);
    const mBranco = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const mBochecha = new THREE.MeshBasicMaterial({ color: '#ff8fa3', transparent: true, opacity: 0.55 });

    for (const k of PARTES_LISTA) {
      const o = new THREE.Group();
      o.name = k;
      this.partes[k] = o;
      this.grupo.add(o);
    }

    // Tronco: camisa + gola
    const t = PARTES.tronco;
    this.partes.tronco.add(capsula(t.raio, t.meiaAltura, mCamisa));
    const gola = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 8, 16), mCamisa);
    gola.rotation.x = Math.PI / 2;
    gola.position.y = t.meiaAltura + t.raio - 0.04;
    this.partes.tronco.add(gola);
    // cinto/limite da calça
    const cintura = new THREE.Mesh(new THREE.CylinderGeometry(t.raio * 1.03, t.raio * 0.97, 0.16, 16), mCalca);
    cintura.position.y = -t.meiaAltura - 0.1;
    cintura.castShadow = true;
    this.partes.tronco.add(cintura);

    // Cabeça
    const c = PARTES.cabeca;
    const cab = this.partes.cabeca;
    cab.add(esfera(c.raio, mPele, 28));
    for (const s of [1, -1]) {
      const olho = esfera(0.048, mPreto, 12);
      olho.scale.set(1, 1.25, 0.6);
      olho.position.set(s * 0.115, 0.02, c.raio - 0.025);
      cab.add(olho);
      const brilho = esfera(0.014, mBranco, 8);
      brilho.position.set(s * 0.115 + 0.015, 0.045, c.raio + 0.005);
      cab.add(brilho);
      const boch = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), mBochecha);
      boch.position.set(s * 0.2, -0.07, c.raio - 0.06);
      boch.lookAt(boch.position.clone().multiplyScalar(2));
      cab.add(boch);
    }
    // orelhas, sobrancelhas e narizinho
    const mSobr = std(a.cabelo, 0.8);
    for (const s of [1, -1]) {
      const orelha = esfera(0.075, mPele, 12);
      orelha.scale.set(0.55, 1, 0.8);
      orelha.position.set(s * (c.raio - 0.01), -0.02, -0.01);
      cab.add(orelha);
      const dentro = esfera(0.045, mBochecha, 10);
      dentro.scale.set(0.4, 1, 0.7);
      dentro.position.set(s * (c.raio + 0.02), -0.02, 0.005);
      cab.add(dentro);
      const sobr = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.055, 3, 8), mSobr);
      sobr.rotation.z = Math.PI / 2 - s * 0.18;
      sobr.position.set(s * 0.12, 0.115, c.raio - 0.035);
      sobr.rotation.y = s * 0.3;
      cab.add(sobr);
    }
    const nariz = esfera(0.03, mPele, 10);
    nariz.scale.set(1.2, 0.9, 0.8);
    nariz.position.set(0, -0.04, c.raio - 0.005);
    cab.add(nariz);
    const boca = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.012, 6, 12, Math.PI), mPreto);
    boca.rotation.z = Math.PI;
    boca.position.set(0, -0.1, c.raio - 0.012);
    cab.add(boca);
    this.montarCabelo(cab, c.raio, a, mCabelo);
    if (a.oculos) {
      for (const s of [1, -1]) {
        const lente = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.014, 6, 16), mPreto);
        lente.position.set(s * 0.115, 0.02, c.raio + 0.005);
        cab.add(lente);
      }
      const ponte = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.015, 0.015), mPreto);
      ponte.position.set(0, 0.04, c.raio + 0.01);
      cab.add(ponte);
    }
    if (a.chapeu === 'bone') {
      const copa = new THREE.Mesh(new THREE.SphereGeometry(c.raio * 1.04, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), mCamisa);
      copa.castShadow = true;
      cab.add(copa);
      const aba = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 16, 1, false, -Math.PI / 2, Math.PI), mCamisa);
      aba.position.set(0, c.raio * 0.42, c.raio * 0.78);
      aba.rotation.x = 0.15;
      cab.add(aba);
    } else if (a.chapeu === 'palha') {
      const mPalha = std('#e3c27a', 0.8);
      const aba = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.025, 24), mPalha);
      aba.position.y = c.raio * 0.62;
      aba.castShadow = true;
      cab.add(aba);
      const topo = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.2, 20), mPalha);
      topo.position.y = c.raio * 0.62 + 0.11;
      topo.castShadow = true;
      cab.add(topo);
      const fita = new THREE.Mesh(new THREE.CylinderGeometry(0.272, 0.272, 0.05, 20), std('#c92a2a'));
      fita.position.y = c.raio * 0.62 + 0.04;
      cab.add(fita);
    }

    // Braços: manga curta + braço de pele + mão
    for (const k of ['bracoE', 'bracoD'] as const) {
      const d = PARTES[k];
      const p = this.partes[k];
      p.add(capsula(d.raio, d.meiaAltura, mPele));
      const manga = new THREE.Mesh(new THREE.CapsuleGeometry(d.raio * 1.4, 0.1, 4, 12), mCamisa);
      manga.position.y = d.meiaAltura + 0.02;
      manga.castShadow = true;
      p.add(manga);
      const mao = esfera(d.raio * 1.25, mPele, 12);
      mao.position.y = -d.meiaAltura - d.raio * 0.6;
      p.add(mao);
      const dedao = esfera(d.raio * 0.5, mPele, 8);
      dedao.position.set(0, -d.meiaAltura - d.raio * 0.4, d.raio * 0.85);
      p.add(dedao);
    }

    // Pernas: calça + tênis
    for (const k of ['pernaE', 'pernaD'] as const) {
      const d = PARTES[k];
      const p = this.partes[k];
      p.add(capsula(d.raio, d.meiaAltura, mCalca));
      const tenis = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.1, 4, 10), mTenis);
      tenis.rotation.x = Math.PI / 2;
      tenis.scale.set(1.15, 1, 0.8);
      tenis.position.set(0, -d.meiaAltura - d.raio + 0.06, 0.05);
      tenis.castShadow = true;
      p.add(tenis);
      const sola = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.03, 0.3), std('#f1f3f5', 0.8));
      sola.position.set(0, -d.meiaAltura - d.raio + 0.015, 0.05);
      p.add(sola);
    }
    for (const k of PARTES_LISTA) mesclarEstaticos(this.partes[k]);
  }

  private montarCabelo(cab: THREE.Object3D, r: number, a: Aparencia, m: THREE.Material) {
    if (a.estiloCabelo === 'careca') return;
    if (a.estiloCabelo === 'black') {
      const b = esfera(r * 1.18, m, 20);
      b.position.set(0, r * 0.32, -r * 0.12);
      b.scale.set(1, 0.85, 1);
      cab.add(b);
      return;
    }
    // calota: cobre topo e nuca, deixa o rosto livre
    const cal = new THREE.Mesh(new THREE.SphereGeometry(r * 1.05, 24, 14, Math.PI * 0.15, Math.PI * 1.7, 0, Math.PI * 0.62), m);
    cal.rotation.y = Math.PI;
    cal.castShadow = true;
    cab.add(cal);
    const franja = new THREE.Mesh(new THREE.SphereGeometry(r * 1.05, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.24), m);
    franja.position.z = 0.02;
    cab.add(franja);
    if (a.estiloCabelo === 'rabo') {
      const rabo = esfera(r * 0.38, m, 12);
      rabo.position.set(0, -r * 0.1, -r * 1.05);
      rabo.scale.set(0.9, 1.3, 0.9);
      cab.add(rabo);
    }
  }

  /** Aplica uma pose no espaço da raiz (misturando com o "levantar" se estiver em transição). */
  aplicarPose(pose: Pose, dt: number): void {
    if (this.blendDe && this.blendT < 1) {
      this.blendT = Math.min(1, this.blendT + dt / this.blendDur);
      const k = THREE.MathUtils.smootherstep(this.blendT, 0, 1);
      for (const p of PARTES_LISTA) {
        this.partes[p].position.lerpVectors(this.blendDe[p].pos, pose[p].pos, k);
        this.partes[p].quaternion.slerpQuaternions(this.blendDe[p].quat, pose[p].quat, k);
      }
      if (this.blendT >= 1) this.blendDe = null;
      return;
    }
    for (const p of PARTES_LISTA) {
      this.partes[p].position.copy(pose[p].pos);
      this.partes[p].quaternion.copy(pose[p].quat);
    }
  }

  /** Transformações das partes no mundo (para iniciar o ragdoll). */
  capturarMundo(): Pose {
    this.grupo.updateMatrixWorld(true);
    const out = novaPose();
    for (const p of PARTES_LISTA) {
      this.partes[p].getWorldPosition(out[p].pos);
      this.partes[p].getWorldQuaternion(out[p].quat);
    }
    return out;
  }

  /**
   * Começa a transição ragdoll → em pé: guarda onde cada parte está agora (mundo)
   * convertido para o novo espaço da raiz.
   */
  iniciarLevantar(mundo: Pose): void {
    this.grupo.updateMatrixWorld(true);
    const inv = this.grupo.matrixWorld.clone().invert();
    const qInv = this.grupo.getWorldQuaternion(new THREE.Quaternion()).invert();
    this.blendDe = novaPose();
    for (const p of PARTES_LISTA) {
      this.blendDe[p].pos.copy(mundo[p].pos).applyMatrix4(inv);
      this.blendDe[p].quat.copy(qInv).multiply(mundo[p].quat);
    }
    this.blendT = 0;
  }

  get levantando(): boolean {
    return this.blendDe !== null;
  }
}
