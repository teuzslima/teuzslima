import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { aparenciaAleatoria, type Aparencia } from '@boteco/shared';
import { PARTES, PARTES_LISTA, novaPose, type Parte, type Pose } from './pose';
import { mesclarEstaticos } from '../render/merge';
import { garrafa } from '../world/modelos';

export { aparenciaAleatoria, type Aparencia };

const std = (c: string | THREE.Color, rough = 0.5) => new THREE.MeshStandardMaterial({ color: c, roughness: rough });

function capsula(raio: number, meia: number, m: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(raio, meia * 2, 4, 12), m);
  mesh.castShadow = true;
  return mesh;
}
function esfera(r: number, m: THREE.Material, seg = 20): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)), m);
  // detalhes pequenos (olhos, nariz, botões) não precisam desenhar no mapa de sombra
  mesh.castShadow = r > 0.06;
  return mesh;
}
function anel(rTopo: number, rBase: number, h: number, m: THREE.Material, y: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTopo, rBase, h, 20, 1, true), m);
  mesh.position.y = y;
  mesh.castShadow = true;
  return mesh;
}
/** Calota esférica (cabelo, boné) com o eixo inclinado para trás. */
function calota(R: number, abertura: number, inclinacao: number, m: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(R, 22, 10, 0, Math.PI * 2, 0, abertura), m);
  mesh.rotation.x = -inclinacao;
  mesh.castShadow = true;
  return mesh;
}
/** Ponto na borda de uma calota (ângulo `a` em volta do eixo; π/2 = frente). */
function bordaCalota(R: number, abertura: number, inclinacao: number, a: number, alvo = new THREE.Vector3()): THREE.Vector3 {
  const s = Math.sin(abertura);
  alvo.set(Math.cos(a) * s * R, Math.cos(abertura) * R, Math.sin(a) * s * R);
  return alvo.applyEuler(new THREE.Euler(-inclinacao, 0, 0));
}
/** Raio da cápsula do tronco na altura y (local). */
function raioTronco(y: number): number {
  const t = PARTES.tronco;
  const fora = Math.max(0, Math.abs(y) - t.meiaAltura);
  return Math.sqrt(Math.max(0, t.raio * t.raio - fora * fora));
}

const texNumeros = new Map<string, THREE.CanvasTexture>();
function texNumero(n: number, cor: string): THREE.CanvasTexture {
  const k = `${n}|${cor}`;
  let t = texNumeros.get(k);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.font = '800 96px "Baloo 2", system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 10;
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.strokeText(String(n), 64, 70);
  g.fillStyle = cor;
  g.fillText(String(n), 64, 70);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  texNumeros.set(k, t);
  return t;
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
  /** Garrafa na mão direita (brinde). */
  private garrafaMao: THREE.Object3D;

  constructor(readonly aparencia: Aparencia) {
    for (const k of PARTES_LISTA) {
      const o = new THREE.Group();
      o.name = k;
      this.partes[k] = o;
      this.grupo.add(o);
    }
    const a = aparencia;
    const m = {
      pele: std(a.pele, 0.45),
      camisa: std(a.camisa, 0.65),
      cor2: std(a.cor2, 0.6),
      calca: std(a.calca, 0.75),
      tenis: std(a.tenis, 0.4),
      cabelo: std(a.cabelo, 0.6),
      // barba e sobrancelha ficam com cor natural mesmo se o cabelo for pintado
      pelo: std(['#d94f70', '#4fa3d9'].includes(a.cabelo) ? '#3b2416' : a.cabelo, 0.7),
      preto: std('#15121a', 0.25),
      branco: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      bochecha: new THREE.MeshBasicMaterial({ color: '#ff8fa3', transparent: true, opacity: 0.5 }),
      dentroOrelha: std(new THREE.Color(a.pele).multiplyScalar(0.8), 0.5),
    };
    this.montarTronco(a, m);
    this.montarCabeca(a, m);
    this.montarBracos(a, m);
    this.montarPernas(a, m);
    for (const k of PARTES_LISTA) mesclarEstaticos(this.partes[k]);
    // depois da mescla: a garrafa liga e desliga
    this.garrafaMao = new THREE.Group();
    this.garrafaMao.position.set(0, -PARTES.bracoD.meiaAltura - PARTES.bracoD.raio * 0.6, 0.02);
    this.garrafaMao.rotation.x = Math.PI - 0.6; // gargalo saindo do punho, inclinado para a frente
    this.garrafaMao.name = 'garrafa_mao';
    this.garrafaMao.visible = false;
    this.partes.bracoD.add(this.garrafaMao);
    this.suporteCigarro.name = 'suporte_cigarro';
    this.grupo.add(this.suporteCigarro);
    // seda nas mãos (minijogo de enrolar): folha aberta com tabaco, depois um tubinho
    const matSeda = new THREE.MeshStandardMaterial({ color: '#f3ecdc', roughness: 0.9, side: THREE.DoubleSide });
    this.sedaPapel = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.09).rotateX(-Math.PI / 2), matSeda);
    this.sedaTabaco = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.014, 0.03).translate(0.085, 0.008, 0), new THREE.MeshStandardMaterial({ color: '#8a5a26', roughness: 1 }));
    this.sedaTabaco.position.x = -0.085;
    this.sedaTubo = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.19, 12).rotateZ(Math.PI / 2), matSeda);
    this.seda.add(this.sedaPapel, this.sedaTabaco, this.sedaTubo);
    this.seda.scale.setScalar(1.5);
    this.seda.name = 'seda_maos';
    this.seda.visible = false;
    this.grupo.add(this.seda);
  }

  /**
   * Suporte do cigarro (filho do grupo). Segue a mão direita e, no trago, vai para o canto da boca:
   * preso só na mão ele afundava dentro da cabeça e sumia.
   */
  readonly suporteCigarro = new THREE.Group();
  private static readonly MAO_POS = new THREE.Vector3(0.02, -PARTES.bracoD.meiaAltura - PARTES.bracoD.raio * 0.75, 0.05);
  private static readonly MAO_ROT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, -0.25, 0, 'YXZ'));
  private static readonly BOCA_POS = new THREE.Vector3(-0.07, -0.115, PARTES.cabeca.raio - 0.03);
  private static readonly BOCA_ROT = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, -0.45, 0, 'YXZ'));
  private _pm = new THREE.Vector3();
  private _pb = new THREE.Vector3();
  private _qm = new THREE.Quaternion();
  private _qb = new THREE.Quaternion();

  private seda = new THREE.Group();
  private sedaPapel: THREE.Mesh;
  private sedaTabaco: THREE.Mesh;
  private sedaTubo: THREE.Mesh;

  /** Seda entre as mãos: 0 nada, 1 aberta (tabaco 0..1), 2 enrolada. Chamar depois de aplicar a pose. */
  posicionarSeda(estado: number, tabaco = 1): void {
    this.seda.visible = estado > 0;
    if (!this.seda.visible) return;
    const e = this.partes.bracoE;
    const d = this.partes.bracoD;
    this._pm.copy(Character.MAO_POS).setX(0).applyQuaternion(e.quaternion).add(e.position);
    this._pb.copy(Character.MAO_POS).setX(0).applyQuaternion(d.quaternion).add(d.position);
    this.seda.position.lerpVectors(this._pm, this._pb, 0.5);
    // segue o giro do tronco (para frente), folha deitada, um pouco à frente das mãos
    this.seda.quaternion.copy(this.partes.tronco.quaternion);
    this.seda.position.add(this._pm.set(0, 0.05, 0.05).applyQuaternion(this.seda.quaternion));
    this.sedaPapel.visible = estado === 1;
    this.sedaTabaco.visible = estado === 1 && tabaco > 0.02;
    this.sedaTabaco.scale.x = Math.max(0.02, tabaco);
    this.sedaTubo.visible = estado === 2;
  }

  /** Posiciona o suporte do cigarro: 0 = na mão, 1 = na boca. Chamar depois de aplicar a pose. */
  posicionarCigarro(fumar: number): void {
    const w = THREE.MathUtils.smoothstep(fumar, 0.55, 0.9);
    const mao = this.partes.bracoD;
    const cab = this.partes.cabeca;
    this._pm.copy(Character.MAO_POS).applyQuaternion(mao.quaternion).add(mao.position);
    this._qm.copy(mao.quaternion).multiply(Character.MAO_ROT);
    this._pb.copy(Character.BOCA_POS).applyQuaternion(cab.quaternion).add(cab.position);
    this._qb.copy(cab.quaternion).multiply(Character.BOCA_ROT);
    this.suporteCigarro.position.lerpVectors(this._pm, this._pb, w);
    this.suporteCigarro.quaternion.slerpQuaternions(this._qm, this._qb, w);
  }

  private itensMao = new Map<string, THREE.Object3D>();
  private itemAtual = '';
  private brindando = false;

  /** O que está na mão direita ('' = nada). Os modelos são feitos na primeira vez. */
  set itemMao(id: string) {
    this.itemAtual = id;
    this.mostrarItem();
  }

  /** Brindando sem nada na mão: aparece uma garrafa. */
  set comGarrafa(v: boolean) {
    this.brindando = v;
    this.mostrarItem();
  }

  private mostrarItem(): void {
    const id = this.itemAtual || (this.brindando ? 'cerveja' : '');
    this.garrafaMao.visible = id !== '';
    for (const [k, o] of this.itensMao) o.visible = k === id;
    if (id && !this.itensMao.has(id)) {
      const o = modeloItemMao(id);
      this.itensMao.set(id, o);
      this.garrafaMao.add(o);
    }
  }

  private montarTronco(a: Aparencia, m: Record<string, THREE.Material>) {
    const t = PARTES.tronco;
    const tr = new THREE.Group();
    this.partes.tronco.add(tr);
    if (a.panca) {
      tr.scale.set(1.1, 1, 1.22);
      tr.position.z = 0.025;
    }
    tr.add(capsula(t.raio, t.meiaAltura, m.camisa));
    const topo = t.meiaAltura + t.raio;
    // gola: regata mostra o colo; camisa de time tem gola de outra cor
    if (a.roupa === 'regata') {
      const colo = esfera(0.13, m.pele, 16);
      colo.scale.set(1.1, 0.55, 0.9);
      colo.position.set(0, topo - 0.035, 0.035);
      tr.add(colo);
    } else {
      const gola = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.03, 8, 20), a.roupa === 'time' ? m.cor2 : m.camisa);
      gola.rotation.x = Math.PI / 2;
      gola.position.y = topo - 0.045;
      tr.add(gola);
    }
    if (a.roupa === 'listrada') {
      for (const y of [-0.19, -0.07, 0.05, 0.17]) {
        const h = 0.05;
        tr.add(anel(raioTronco(y + h / 2) + 0.004, raioTronco(y - h / 2) + 0.004, h, m.cor2, y));
      }
    }
    if (a.roupa === 'time') {
      // número nas costas (camisa fictícia, sem escudo) e faixa lateral
      const n = new THREE.Mesh(
        new THREE.CylinderGeometry(t.raio + 0.004, t.raio + 0.004, 0.2, 12, 1, true, Math.PI - 0.62, 1.24),
        new THREE.MeshStandardMaterial({ map: texNumero(a.numero, a.cor2), alphaTest: 0.5, roughness: 0.6 }),
      );
      n.position.y = 0.01;
      tr.add(n);
      for (const s of [-1, 1]) {
        const faixa = new THREE.Mesh(new THREE.CylinderGeometry(t.raio + 0.003, t.raio + 0.003, 0.34, 6, 1, true, s * Math.PI / 2 - 0.08, 0.16), m.cor2);
        tr.add(faixa);
      }
    }
    // cós da calça/bermuda + cinto
    const cintura = anel(t.raio * 1.03, t.raio * 0.97, 0.16, m.calca, -t.meiaAltura - 0.1);
    tr.add(cintura);
    const fundo = new THREE.Mesh(new THREE.CircleGeometry(t.raio * 0.97, 20), m.calca);
    fundo.rotation.x = Math.PI / 2;
    fundo.position.y = -t.meiaAltura - 0.18;
    tr.add(fundo);
    tr.add(anel(t.raio * 1.045, t.raio * 1.04, 0.03, std('#3b2a20', 0.5), -t.meiaAltura - 0.04));
  }

  private montarCabeca(a: Aparencia, m: Record<string, THREE.Material>) {
    const r = PARTES.cabeca.raio;
    const cab = this.partes.cabeca;
    cab.add(esfera(r, m.pele, 26));
    // olhos de vinil com brilho
    for (const s of [1, -1]) {
      const olho = esfera(0.054, m.preto, 14);
      olho.scale.set(0.95, 1.3, 0.55);
      olho.position.set(s * 0.12, 0.0, r - 0.028);
      olho.lookAt(olho.position.clone().multiplyScalar(2));
      cab.add(olho);
      const brilho = esfera(0.017, m.branco, 8);
      brilho.position.set(s * 0.12 + 0.017, 0.03, r - 0.0);
      cab.add(brilho);
      const brilho2 = esfera(0.008, m.branco, 6);
      brilho2.position.set(s * 0.12 - 0.014, -0.025, r - 0.004);
      cab.add(brilho2);
      const boch = new THREE.Mesh(new THREE.CircleGeometry(0.048, 16), m.bochecha);
      boch.position.set(s * 0.2, -0.085, r - 0.055);
      boch.lookAt(boch.position.clone().multiplyScalar(2));
      cab.add(boch);
      // orelhas
      const orelha = esfera(0.075, m.pele, 12);
      orelha.scale.set(0.55, 1, 0.8);
      orelha.position.set(s * (r - 0.01), -0.03, -0.01);
      cab.add(orelha);
      const dentro = esfera(0.045, m.dentroOrelha, 10);
      dentro.scale.set(0.4, 1, 0.7);
      dentro.position.set(s * (r + 0.02), -0.03, 0.005);
      cab.add(dentro);
      // sobrancelhas arqueadas
      const sobr = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 10, Math.PI * 0.7), m.pelo);
      sobr.rotation.z = Math.PI * 0.15;
      sobr.position.set(s * 0.12, 0.085, r - 0.03);
      sobr.lookAt(new THREE.Vector3(s * 0.12, 0.085, r * 3));
      sobr.rotateZ(Math.PI * 0.15);
      cab.add(sobr);
    }
    const nariz = esfera(0.032, m.pele, 12);
    nariz.scale.set(1.25, 0.9, 0.8);
    nariz.position.set(0, -0.045, r - 0.004);
    cab.add(nariz);

    const barba = a.pelos === 'barba';
    const boca = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.013, 6, 14, Math.PI), m.preto);
    boca.rotation.z = Math.PI;
    boca.position.set(0, -0.1, barba ? r * 1.045 : r - 0.012);
    cab.add(boca);

    if (a.pelos === 'bigode' || a.pelos === 'barba' || a.pelos === 'cavanhaque') {
      if (a.pelos !== 'cavanhaque') {
        for (const s of [1, -1]) {
          const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.05, 4, 8), m.pelo);
          b.rotation.z = s * (Math.PI / 2 + 0.35);
          b.position.set(s * 0.04, -0.074, barba ? r * 1.05 : r - 0.002);
          cab.add(b);
        }
      }
      if (barba) {
        const casca = new THREE.Mesh(new THREE.SphereGeometry(r * 1.035, 24, 10, Math.PI / 2 - 1.25, 2.5, Math.PI * 0.6, Math.PI * 0.3), m.pelo);
        casca.rotation.y = Math.PI;
        casca.castShadow = true;
        cab.add(casca);
        const queixo = esfera(0.1, m.pelo, 12);
        queixo.scale.set(1.2, 0.8, 0.8);
        queixo.position.set(0, -0.24, r * 0.62);
        cab.add(queixo);
      }
      if (a.pelos === 'cavanhaque') {
        const c = esfera(0.04, m.pelo, 10);
        c.scale.set(0.9, 1.5, 0.7);
        c.position.set(0, -0.245, 0.235);
        c.rotation.x = -0.6;
        cab.add(c);
      }
    }

    this.montarCabelo(cab, r, a, m.cabelo);

    if (a.oculos) {
      for (const s of [1, -1]) {
        const lente = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.013, 6, 18), m.preto);
        lente.position.set(s * 0.12, 0.0, r + 0.0);
        lente.lookAt(new THREE.Vector3(s * 0.12, 0, r * 3));
        cab.add(lente);
        const haste = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.014, 0.26), m.preto);
        haste.position.set(s * 0.255, 0.02, 0.15);
        haste.rotation.y = s * 0.42;
        cab.add(haste);
      }
      const ponte = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.014, 0.014), m.preto);
      ponte.position.set(0, 0.02, r + 0.01);
      cab.add(ponte);
    }

    if (a.chapeu === 'bone') {
      const R = r * 1.1;
      const incl = 0.38;
      cab.add(calota(R, Math.PI * 0.5, incl, m.cor2));
      const frente = bordaCalota(R, Math.PI * 0.5, incl, Math.PI / 2);
      const aba = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.022, 20, 1, false, -Math.PI / 2, Math.PI), m.cor2);
      aba.scale.set(1, 1, 0.95);
      aba.position.set(0, frente.y - 0.015, frente.z - 0.03);
      aba.rotation.x = 0.12;
      aba.castShadow = true;
      cab.add(aba);
      const botao = esfera(0.025, m.cor2, 8);
      botao.position.set(0, Math.cos(incl) * R, -Math.sin(incl) * R);
      cab.add(botao);
      const painel = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), m.camisa);
      const p = bordaCalota(R + 0.002, Math.PI * 0.32, incl, Math.PI / 2);
      painel.position.copy(p);
      painel.lookAt(p.clone().multiplyScalar(2));
      cab.add(painel);
    } else if (a.chapeu === 'palha') {
      const mPalha = std('#e3c27a', 0.85);
      const aba = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.025, 28), mPalha);
      aba.position.y = r * 0.62;
      aba.castShadow = true;
      cab.add(aba);
      const borda = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.018, 6, 28), mPalha);
      borda.rotation.x = Math.PI / 2;
      borda.position.y = r * 0.62 + 0.01;
      cab.add(borda);
      const topo = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.27, 0.2, 22), mPalha);
      topo.position.y = r * 0.62 + 0.11;
      topo.castShadow = true;
      cab.add(topo);
      const fita = new THREE.Mesh(new THREE.CylinderGeometry(0.272, 0.272, 0.05, 22), m.cor2);
      fita.position.y = r * 0.62 + 0.04;
      cab.add(fita);
    }
  }

  private montarCabelo(cab: THREE.Object3D, r: number, a: Aparencia, m: THREE.Material) {
    const est = a.estiloCabelo;
    if (est === 'careca') return;
    if (est === 'black') {
      // black power: bola fofa atrás e em cima, deixando o rosto livre
      const c = new THREE.Vector3(0, r * 0.45, -r * 0.33);
      const R = r * 1.18;
      const b = esfera(R, m, 24);
      b.position.copy(c);
      cab.add(b);
      const dir = new THREE.Vector3();
      for (let i = 0; i < 18; i++) {
        const u = (i + 0.5) / 18;
        const th = Math.acos(1 - u * 1.6);
        const ph = i * 2.39996;
        dir.set(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph));
        if (dir.z > 0.35 && dir.y < 0.6) continue;
        const bolota = esfera(r * 0.34, m, 10);
        bolota.position.copy(c).addScaledVector(dir, R * 0.93);
        cab.add(bolota);
      }
      return;
    }
    const R = r * (est === 'cacheado' ? 1.08 : 1.06);
    const abre = Math.PI * 0.5;
    const incl = 0.55;
    cab.add(calota(R, abre, incl, m));
    if (est === 'curto' || est === 'rabo') {
      // franjinha: mechas ao longo da linha do cabelo
      const p = new THREE.Vector3();
      for (let i = 0; i < 7; i++) {
        const ang = Math.PI / 2 + (i - 3) * 0.26;
        bordaCalota(R - 0.01, abre, incl, ang, p);
        const mecha = esfera(0.06, m, 10);
        mecha.scale.set(1.15, 0.75, 0.55);
        mecha.position.copy(p).add(new THREE.Vector3(0, -0.015 - 0.012 * (i % 2), 0));
        mecha.lookAt(p.clone().multiplyScalar(2));
        cab.add(mecha);
      }
      // costeletas
      for (const s of [1, -1]) {
        const cost = esfera(0.05, m, 8);
        cost.scale.set(0.5, 1.3, 0.8);
        cost.position.set(s * r * 0.93, 0.02, r * 0.22);
        cab.add(cost);
      }
    }
    if (est === 'cacheado') {
      const p = new THREE.Vector3();
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        bordaCalota(R, abre * (0.55 + 0.4 * (i % 2)), incl, ang, p);
        const cacho = esfera(r * 0.24, m, 10);
        cacho.position.copy(p);
        cab.add(cacho);
      }
      const topo = esfera(r * 0.3, m, 10);
      topo.position.copy(bordaCalota(R, 0.0001, incl, 0));
      cab.add(topo);
    }
    if (est === 'rabo') {
      const elastico = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.018, 6, 12), std(a.cor2, 0.5));
      elastico.position.set(0, r * 0.35, -r * 1.02);
      elastico.rotation.x = Math.PI / 2 - 0.6;
      cab.add(elastico);
      const rabo = esfera(r * 0.3, m, 14);
      rabo.scale.set(0.85, 1.6, 0.85);
      rabo.position.set(0, -r * 0.05, -r * 1.18);
      rabo.rotation.x = 0.35;
      cab.add(rabo);
    }
  }

  private montarBracos(a: Aparencia, m: Record<string, THREE.Material>) {
    for (const k of ['bracoE', 'bracoD'] as const) {
      const d = PARTES[k];
      const p = this.partes[k];
      p.add(capsula(d.raio, d.meiaAltura, m.pele));
      if (a.roupa !== 'regata') {
        const manga = new THREE.Mesh(new THREE.CapsuleGeometry(d.raio * 1.4, 0.1, 4, 12), m.camisa);
        manga.position.y = d.meiaAltura + 0.02;
        manga.castShadow = true;
        p.add(manga);
        const barra = anel(d.raio * 1.44, d.raio * 1.44, 0.025, a.roupa === 'camiseta' ? m.camisa : m.cor2, d.meiaAltura - 0.05);
        p.add(barra);
      }
      const mao = esfera(d.raio * 1.3, m.pele, 14);
      mao.scale.set(1, 1.05, 0.9);
      mao.position.y = -d.meiaAltura - d.raio * 0.6;
      p.add(mao);
      const dedao = esfera(d.raio * 0.5, m.pele, 8);
      dedao.position.set(0, -d.meiaAltura - d.raio * 0.35, d.raio * 0.9);
      p.add(dedao);
    }
  }

  private montarPernas(a: Aparencia, m: Record<string, THREE.Material>) {
    for (const k of ['pernaE', 'pernaD'] as const) {
      const d = PARTES[k];
      const p = this.partes[k];
      const topo = d.meiaAltura + d.raio;
      const base = -topo;
      if (a.bermuda) {
        p.add(capsula(d.raio * 0.85, d.meiaAltura, m.pele));
        const b = anel(d.raio * 1.18, d.raio * 1.25, 0.26, m.calca, topo - 0.13);
        p.add(b);
        const barra = new THREE.Mesh(new THREE.TorusGeometry(d.raio * 1.24, 0.012, 6, 16), m.calca);
        barra.rotation.x = Math.PI / 2;
        barra.position.y = topo - 0.26;
        p.add(barra);
      } else {
        p.add(capsula(d.raio, d.meiaAltura, m.calca));
        const barra = anel(d.raio * 1.12, d.raio * 1.18, 0.06, m.calca, base + 0.1);
        p.add(barra);
      }
      if (a.chinelo) {
        const pe = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.1, 4, 10), m.pele);
        pe.rotation.x = Math.PI / 2;
        pe.scale.set(1.1, 1, 0.7);
        pe.position.set(0, base + 0.055, 0.06);
        pe.castShadow = true;
        p.add(pe);
        const sola = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.028, 0.3, 2, 0.012), m.tenis);
        sola.position.set(0, base + 0.014, 0.06);
        sola.castShadow = true;
        p.add(sola);
        const tira = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.013, 6, 12, Math.PI), std('#f8f9fa', 0.5));
        tira.scale.set(1.05, 0.8, 1);
        tira.position.set(0, base + 0.03, 0.08);
        p.add(tira);
      } else {
        const tenis = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.1, 4, 12), m.tenis);
        tenis.rotation.x = Math.PI / 2;
        tenis.scale.set(1.15, 1, 0.8);
        tenis.position.set(0, base + 0.07, 0.05);
        tenis.castShadow = true;
        p.add(tenis);
        const sola = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.04, 0.31, 2, 0.015), std('#f1f3f5', 0.8));
        sola.position.set(0, base + 0.02, 0.05);
        sola.castShadow = true;
        p.add(sola);
        const cadarco = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.02, 0.1, 2, 0.008), std('#f8f9fa', 0.6));
        cadarco.position.set(0, base + 0.135, 0.1);
        cadarco.rotation.x = 0.35;
        p.add(cadarco);
      }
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

/** Modelinhos do que se segura na mão (centrados no punho, eixo +Y saindo da mão). */
function modeloItemMao(id: string): THREE.Object3D {
  const g = new THREE.Group();
  const m = (cor: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: cor, roughness: 0.4, ...extra });
  const cil = (rt: number, rb: number, h: number, mat: THREE.Material, y = 0) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 14), mat);
    c.position.y = y;
    c.castShadow = true;
    g.add(c);
    return c;
  };
  switch (id) {
    case 'cerveja': {
      const b = garrafa();
      b.scale.setScalar(1.9);
      b.position.set(0, -0.21, 0);
      g.add(b);
      return g;
    }
    case 'latinha':
    case 'refri': {
      cil(0.034, 0.034, 0.12, m(id === 'refri' ? '#2b8a3e' : '#c92a2a', { metalness: 0.5 }));
      cil(0.03, 0.03, 0.008, m('#ced4da', { metalness: 0.9, roughness: 0.2 }), 0.063);
      break;
    }
    case 'cachaca': {
      cil(0.032, 0.026, 0.075, new THREE.MeshStandardMaterial({ color: '#e7f5ff', transparent: true, opacity: 0.45, roughness: 0.05 }));
      cil(0.027, 0.024, 0.045, m('#f2c14e', { emissive: '#8a5a00', emissiveIntensity: 0.2 }), -0.012);
      break;
    }
    case 'agua': {
      cil(0.03, 0.032, 0.16, new THREE.MeshStandardMaterial({ color: '#a5d8ff', transparent: true, opacity: 0.6, roughness: 0.05 }));
      cil(0.014, 0.014, 0.025, m('#1c7ed6'), 0.092);
      break;
    }
    case 'espetinho': {
      cil(0.005, 0.005, 0.3, m('#e9c28b'), 0.05);
      for (let i = 0; i < 3; i++) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.04, 0.045), m(i === 1 ? '#c2410c' : '#7c2d12', { roughness: 0.8 }));
        c.position.y = 0.08 + i * 0.05;
        c.rotation.y = i * 0.6;
        g.add(c);
      }
      break;
    }
    case 'caldinho': {
      cil(0.036, 0.03, 0.06, m('#f8f9fa'));
      cil(0.032, 0.032, 0.005, m('#5c3a1e', { roughness: 0.9 }), 0.026);
      break;
    }
    default: {
      // pacotinho (amendoim, salgadinho)
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.03), m(id === 'amendoim' ? '#e03131' : '#f59f00', { roughness: 0.5 }));
      p.castShadow = true;
      g.add(p);
    }
  }
  g.scale.setScalar(1.75);
  return g;
}
