import * as THREE from 'three';
import {
  BAR_AREA_EXTERNA,
  CALCADA_ALTURA,
  CALCADA_FIM,
  BAIRRO_NOME,
  CHURRASQUINHO,
  FAROL,
  LIMITES,
  PERGOLA,
  POSTO,
  POSTES,
  PRACA,
  PRACA_NOME,
  PONTO_ONIBUS,
  PREDIOS,
  RUA_MEIA_LARGURA,
  rng,
  type Predio,
} from '@boteco/shared';
import type { Physics } from '../physics/Physics';
import { caixa, mat, type AssetRegistry } from '../assets/AssetRegistry';
import { mesclarEstaticos } from '../render/merge';
import { asfalto, calcadaOndas, faixaCentral, ladrilho, letreiro, listras, muroPichado, pocaDeLuz, telaTV } from '../render/textures';
import { azulejo, bandeiraBrasil, bandeirinhas, carroPopular, estufaSalgados, filtroDeBarro, flamula, quadroNegro, totemPrecos, ventilador } from './brasilidades';
import { ALTURA_LANTERNA, cartazShow, criarFacho, criarFarol, logoXe, torreApartamentos } from './marcos';

const ALTURA_POSTE = 6.6;
const H = CALCADA_ALTURA;

/** Face da fachada de um prédio: centro, rotação e largura. Local +Z = para fora. */
interface Fachada {
  cx: number;
  cz: number;
  rotY: number;
  largura: number;
  profundidade: number;
}

function fachada(p: Predio): Fachada {
  const w = p.x1 - p.x0;
  const d = p.z1 - p.z0;
  switch (p.frente) {
    case 'S':
      return { cx: (p.x0 + p.x1) / 2, cz: p.z1, rotY: 0, largura: w, profundidade: d };
    case 'N':
      return { cx: (p.x0 + p.x1) / 2, cz: p.z0, rotY: Math.PI, largura: w, profundidade: d };
    case 'L':
      return { cx: p.x1, cz: (p.z0 + p.z1) / 2, rotY: Math.PI / 2, largura: d, profundidade: w };
    case 'O':
      return { cx: p.x0, cz: (p.z0 + p.z1) / 2, rotY: -Math.PI / 2, largura: d, profundidade: w };
  }
}

/** Converte coordenadas locais da fachada para o mundo. */
function paraMundo(f: Fachada, lx: number, lz: number): [number, number] {
  const c = Math.cos(f.rotY);
  const s = Math.sin(f.rotY);
  return [f.cx + lx * c + lz * s, f.cz - lx * s + lz * c];
}

/**
 * Monta o bairro inteiro a partir do layout compartilhado: chão, ruas, prédios, praça,
 * postes com fios, muros pichados e colisores estáticos.
 */
/** Quantas PointLights reais existem (o resto do bairro usa emissive). */
const LUZES_ATIVAS = 6;

export class Bairro {
  readonly grupo = new THREE.Group();
  /** Poucas PointLights reais, emprestadas às fontes de luz mais perto do jogador. */
  private slots: { luz: THREE.PointLight; fonte: number; proxima: number; peso: number }[] = [];
  /** Todas as fontes de luz do bairro (postes, bar, posto...): só dados, sem custo no shader. */
  private fontes: { pos: THREE.Vector3; cor: THREE.Color; int: number; dist: number; decay: number }[] = [];
  private postesPos: THREE.Vector3[] = [];
  private tempoLuz = 0;
  private fumaca: { s: THREE.Sprite; t: number }[] = [];
  private brasas: THREE.Mesh | null = null;
  /** Tela da TV do bar (ganha canais sincronizados no M4). */
  tela: THREE.Mesh | null = null;
  private r = rng(7);
  /** Fachos do farol (giram; ficam fora do grupo mesclado). */
  private facho: THREE.Group | null = null;
  /** Pás dos ventiladores de teto do bar (giram). */
  private pas: THREE.Group[] = [];

  constructor(
    private fisica: Physics,
    private scene: THREE.Scene,
    private assets: AssetRegistry,
  ) {
    scene.add(this.grupo);
    this.chaoERuas();
    this.muros();
    for (const p of PREDIOS) this.predio(p);
    this.areaExternaBar();
    this.praca();
    this.pontoDeOnibus();
    this.postes();
    this.horizonte();
    this.torres();
    // Junta tudo que é estático (menos visuais que serão trocados por .glb)
    mesclarEstaticos(this.grupo, (o) => !!o.name && this.assets.tem(o.name));
    this.adotarLuzes();
  }

  /**
   * Cada PointLight custa em todo pixel iluminado de todo material. Em vez de 18 luzes
   * fixas, viram "fontes" e só LUZES_ATIVAS luzes reais vão para as mais próximas.
   * O número de luzes nunca muda (mudar recompila todos os shaders e engasga).
   */
  private adotarLuzes(): void {
    this.grupo.updateMatrixWorld(true);
    const achadas: THREE.PointLight[] = [];
    this.grupo.traverse((o) => {
      if ((o as THREE.PointLight).isPointLight) achadas.push(o as THREE.PointLight);
    });
    for (const l of achadas) {
      this.fontes.push({ pos: l.getWorldPosition(new THREE.Vector3()), cor: l.color.clone(), int: l.intensity, dist: l.distance, decay: l.decay });
      l.removeFromParent();
    }
    for (const p of this.postesPos) this.fontes.push({ pos: p, cor: new THREE.Color('#ffb15e'), int: 38, dist: 17, decay: 1.6 });
    for (let i = 0; i < LUZES_ATIVAS; i++) {
      const luz = new THREE.PointLight('#ffffff', 0, 10, 1.5);
      this.scene.add(luz);
      this.slots.push({ luz, fonte: -1, proxima: -1, peso: 0 });
    }
  }

  private distribuirLuzes(foco: THREE.Vector3): void {
    const nota = this.fontes.map((f, i) => [f.pos.distanceTo(foco) - f.dist * 0.6, i] as const);
    nota.sort((a, b) => a[0] - b[0]);
    const top = new Set(nota.slice(0, this.slots.length).map((n) => n[1]));
    const faltam = new Set(top);
    for (const s of this.slots) faltam.delete(s.proxima);
    const novas = [...faltam];
    // slots cuja fonte saiu do top recebem as novas (apagam e reacendem no lugar novo)
    for (const s of this.slots) if (!top.has(s.proxima) && novas.length) s.proxima = novas.shift()!;
  }

  private animarLuzes(dt: number): void {
    for (const s of this.slots) {
      if (s.fonte !== s.proxima) {
        s.peso -= dt * 6;
        if (s.peso <= 0) {
          s.peso = 0;
          s.fonte = s.proxima;
        }
      } else if (s.peso < 1) s.peso = Math.min(1, s.peso + dt * 4);
      const f = this.fontes[s.fonte];
      if (!f) {
        s.luz.intensity = 0;
        continue;
      }
      s.luz.position.copy(f.pos);
      s.luz.color.copy(f.cor);
      s.luz.distance = f.dist;
      s.luz.decay = f.decay;
      s.luz.intensity = f.int * s.peso;
    }
  }

  private add(o: THREE.Object3D): THREE.Object3D {
    this.grupo.add(o);
    return o;
  }

  // ───────────────────────────── chão e ruas ─────────────────────────────
  private chaoERuas(): void {
    const f = this.fisica;
    // Chão infinito (asfalto escuro sumindo na neblina)
    const tAsf = asfalto();
    tAsf.repeat.set(60, 60);
    const chao = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ map: tAsf, roughness: 0.92 }));
    chao.rotation.x = -Math.PI / 2;
    chao.receiveShadow = true;
    this.add(chao);
    f.addStaticBox(0, -0.5, 0, 200, 0.5, 200);

    // Faixas centrais tracejadas
    const tFaixa = faixaCentral();
    const mFaixa = new THREE.MeshBasicMaterial({ map: tFaixa, transparent: true, depthWrite: false });
    const fx = new THREE.Mesh(new THREE.PlaneGeometry(LIMITES.x1 - LIMITES.x0 + 60, 0.18), mFaixa);
    (fx.material as THREE.MeshBasicMaterial).map!.repeat.set(30, 1);
    fx.rotation.x = -Math.PI / 2;
    fx.position.y = 0.012;
    this.add(fx);
    const tFaixa2 = faixaCentral();
    tFaixa2.repeat.set(20, 1);
    const fz = new THREE.Mesh(new THREE.PlaneGeometry(LIMITES.z1 - LIMITES.z0, 0.18), new THREE.MeshBasicMaterial({ map: tFaixa2, transparent: true, depthWrite: false }));
    fz.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    fz.position.y = 0.012;
    this.add(fz);
    // Faixa de pedestre no cruzamento
    const mZebra = new THREE.MeshBasicMaterial({ color: '#e9e4d8', transparent: true, opacity: 0.8 });
    for (let i = 0; i < 6; i++) {
      for (const s of [-1, 1]) {
        const z1 = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 2.4), mZebra);
        z1.rotation.x = -Math.PI / 2;
        z1.position.set(-2.75 + i * 1.1, 0.013, s * 5.6);
        this.add(z1);
        const z2 = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.5), mZebra);
        z2.rotation.x = -Math.PI / 2;
        z2.position.set(s * 5.6, 0.013, -2.75 + i * 1.1);
        this.add(z2);
      }
    }

    // Quadras: plataforma na altura da calçada, com topo de pedra portuguesa
    const tCalc = calcadaOndas();
    const mMeioFio = mat('#a9a39a', { rough: 0.9 });
    const lotes = new THREE.MeshStandardMaterial({ color: '#4a4338', roughness: 1 });
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const x0 = RUA_MEIA_LARGURA;
        const x1 = LIMITES.x1;
        const z0 = RUA_MEIA_LARGURA;
        const z1 = LIMITES.z1;
        const cx = (sx * (x0 + x1)) / 2;
        const cz = (sz * (z0 + z1)) / 2;
        const w = x1 - x0;
        const d = z1 - z0;
        const base = caixa(w, H, d, mMeioFio, cx, H / 2, cz);
        base.castShadow = false;
        this.add(base);
        f.addStaticBox(cx, H / 2, cz, w / 2, H / 2, d / 2);
        // calçada (faixa de 3 m nas duas bordas que dão para a rua)
        const tA = tCalc.clone();
        tA.needsUpdate = true;
        tA.repeat.set(w / 1.6, 2);
        const calcA = new THREE.Mesh(new THREE.PlaneGeometry(w, CALCADA_FIM - RUA_MEIA_LARGURA), new THREE.MeshStandardMaterial({ map: tA, roughness: 0.85 }));
        calcA.rotation.x = -Math.PI / 2;
        calcA.position.set(cx, H + 0.003, sz * (CALCADA_FIM + RUA_MEIA_LARGURA) / 2);
        calcA.receiveShadow = true;
        this.add(calcA);
        const tB = tCalc.clone();
        tB.needsUpdate = true;
        tB.repeat.set(2, (d - 3) / 1.6);
        const calcB = new THREE.Mesh(new THREE.PlaneGeometry(CALCADA_FIM - RUA_MEIA_LARGURA, d - 3), new THREE.MeshStandardMaterial({ map: tB, roughness: 0.85 }));
        calcB.rotation.x = -Math.PI / 2;
        calcB.position.set((sx * (CALCADA_FIM + RUA_MEIA_LARGURA)) / 2, H + 0.002, sz * (CALCADA_FIM + z1) / 2);
        calcB.receiveShadow = true;
        this.add(calcB);
        // miolo da quadra (terra/cimento)
        const miolo = new THREE.Mesh(new THREE.PlaneGeometry(x1 - CALCADA_FIM, z1 - CALCADA_FIM), lotes);
        miolo.rotation.x = -Math.PI / 2;
        miolo.position.set((sx * (CALCADA_FIM + x1)) / 2, H + 0.001, (sz * (CALCADA_FIM + z1)) / 2);
        miolo.receiveShadow = true;
        this.add(miolo);
      }

    // Fim das ruas: barreira invisível (os cones da "obra" ficam na frente)
    for (const s of [-1, 1]) {
      f.addStaticBox(s * (LIMITES.x1 + 0.3), 2, 0, 0.3, 2, CALCADA_FIM);
      f.addStaticBox(0, 2, s * (LIMITES.z1 + 0.3), CALCADA_FIM, 2, 0.3);
    }
    // Placas da obra
    for (const [x, z, rot] of [
      [-48.6, -2.6, Math.PI / 2],
      [48.6, 2.6, -Math.PI / 2],
      [2.6, -28.6, 0],
      [-2.6, 28.6, Math.PI],
    ] as const) {
      const placa = new THREE.Mesh(
        new THREE.PlaneGeometry(2.2, 1.1),
        new THREE.MeshBasicMaterial({ map: letreiro('OBRA DA PREFEITURA', 'Previsão de entrega: 2019', { fundo: '#ffd43b', cor: '#1a1a1a', borda: '#1a1a1a' }), toneMapped: false }),
      );
      placa.position.set(x, 1.4, z);
      placa.rotation.y = rot;
      this.add(placa);
      this.add(caixa(0.06, 0.9, 0.06, mat('#555'), x, 0.45, z));
    }
  }

  // ───────────────────────────── muros ─────────────────────────────
  /** Muro reto de A até B, com pichação e colisor. */
  private muro(ax: number, az: number, bx: number, bz: number, h: number, seed: number, cor = '#d9cdb8', base = H): void {
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.1) return;
    const ang = Math.atan2(bz - az, bx - ax);
    // UV esticado na geometria (repetição a cada 8 m) para todos os muros dividirem poucos materiais
    const geo = new THREE.BoxGeometry(len, h, 0.25);
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (len / 8));
    const m = new THREE.Mesh(geo, this.materialMuro(Math.abs(Math.round(seed)) % 5, cor));
    m.position.set((ax + bx) / 2, base + h / 2, (az + bz) / 2);
    m.rotation.y = -ang;
    m.castShadow = m.receiveShadow = true;
    this.add(m);
    this.fisica.addStaticBox(m.position.x, m.position.y, m.position.z, len / 2, h / 2, 0.125, -ang);
  }

  private matsMuro = new Map<string, THREE.MeshStandardMaterial>();
  private materialMuro(variante: number, cor: string): THREE.MeshStandardMaterial {
    const k = `${variante}|${cor}`;
    let m = this.matsMuro.get(k);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ map: muroPichado(variante * 97 + 13, cor), roughness: 0.95 });
      this.matsMuro.set(k, m);
    }
    return m;
  }

  private muros(): void {
    const { x0, x1, z0, z1 } = LIMITES;
    const h = 2.6;
    let s = 11;
    this.muro(x0, z0, -CALCADA_FIM, z0, h, s++);
    this.muro(CALCADA_FIM, z0, x1, z0, h, s++);
    this.muro(x0, z1, -CALCADA_FIM, z1, h, s++);
    this.muro(CALCADA_FIM, z1, x1, z1, h, s++);
    this.muro(x0, z0, x0, -CALCADA_FIM, h, s++);
    this.muro(x0, CALCADA_FIM, x0, z1, h, s++);
    this.muro(x1, z0, x1, -CALCADA_FIM, h, s++);
    this.muro(x1, CALCADA_FIM, x1, z1, h, s++);
    // Fim da transversal: muro pichado atravessando a rua
    this.muro(-CALCADA_FIM, z0, CALCADA_FIM, z0, h, s++, '#cfc2e0', 0);
    this.muro(-CALCADA_FIM, z1, CALCADA_FIM, z1, h, s++, '#f0d2b8', 0);
    // Lateral das quadras oeste, ao longo da transversal
    this.muro(-7.3, z0, -7.3, -8.2, 2.2, s++);
    this.muro(-7.3, 8.2, -7.3, z1, 2.2, s++);
    this.muro(7.3, z0, 7.3, -12.5, 2.2, s++);
  }

  // ───────────────────────────── prédios ─────────────────────────────
  private predio(p: Predio): void {
    if (p.tipo === 'bar') return this.bar(p);
    if (p.tipo === 'mercadinho') return this.mercadinho(p);
    if (p.tipo === 'casa_show') return this.xe(p);
    if (p.tipo === 'posto') return this.posto(p);
    const w = p.x1 - p.x0;
    const d = p.z1 - p.z0;
    const cx = (p.x0 + p.x1) / 2;
    const cz = (p.z0 + p.z1) / 2;
    const corpo = this.assets.visual(p.id, () => {
      const g = new THREE.Group();
      g.add(caixa(w, p.h, d, mat(p.cor, { rough: 0.85 }), 0, p.h / 2, 0));
      g.add(caixa(w + 0.3, 0.22, d + 0.3, mat('#8a8178', { rough: 0.9 }), 0, p.h + 0.11, 0));
      g.add(caixa(w + 0.3, 0.5, 0.15, mat('#e9e2d6'), 0, p.h + 0.47, d / 2 + 0.07)); // platibanda
      g.add(caixa(w + 0.3, 0.5, 0.15, mat('#e9e2d6'), 0, p.h + 0.47, -d / 2 - 0.07));
      // caixa d'água azul em cima (clássico)
      const cxa = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.5, 0.8, 14), mat('#3f7fd9', { rough: 0.5 }));
      cxa.position.set(w / 4, p.h + 0.62, -d / 4);
      cxa.castShadow = true;
      g.add(cxa);
      return g;
    });
    corpo.position.set(cx, H, cz);
    this.add(corpo);
    this.fisica.addStaticBox(cx, H + p.h / 2, cz, w / 2, p.h / 2, d / 2);

    const f = fachada(p);
    const fg = new THREE.Group();
    fg.position.set(f.cx, H, f.cz);
    fg.rotation.y = f.rotY;
    this.add(fg);

    const acesa = this.r() < 0.6;
    const mJanela = acesa ? mat('#ffd9a0', { emissive: '#ffb860', emissiveIntensity: 1.3 }) : mat('#2c3550', { rough: 0.2, metal: 0.3 });
    const mPorta = mat('#6b3e26', { rough: 0.7 });
    const mMoldura = mat('#f8f1e5');

    if (p.tipo === 'casa') {
      fg.add(caixa(1.05, 2.15, 0.1, mPorta, 0, 1.075, 0.05));
      fg.add(caixa(0.08, 0.08, 0.08, mat('#d4af37', { metal: 0.8, rough: 0.3 }), 0.38, 1.05, 0.12));
      for (const s of [-1, 1]) {
        const x = s * Math.min(f.largura / 4 + 0.3, 2.4);
        fg.add(caixa(1.3, 1.15, 0.1, mMoldura, x, 1.55, 0.04));
        fg.add(caixa(1.1, 0.95, 0.12, mJanela, x, 1.55, 0.05));
        // grade de ferro na janela
        for (let k = -2; k <= 2; k++) fg.add(caixa(0.03, 0.95, 0.03, mat('#2b2b2b', { metal: 0.6 }), x + k * 0.22, 1.55, 0.13));
      }
      // lampadinha acima da porta
      fg.add(caixa(0.18, 0.12, 0.12, mat('#fff2c0', { emissive: '#ffd27a', emissiveIntensity: 2 }), 0, 2.45, 0.1));
      // número da casa
      const num = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.25), new THREE.MeshBasicMaterial({ map: letreiro(p.id.replace('casa_', 'Nº '), null, { fundo: '#1c3d6e', cor: '#ffffff', w: 256, h: 128 }) }));
      num.position.set(0.85, 2.0, 0.11);
      fg.add(num);
      // murinho da frente com portão aberto
      this.murinho(f, 0.75, 1.3, p);
    } else if (p.tipo === 'pensao') {
      for (let andar = 0; andar < 2; andar++)
        for (let i = 0; i < 4; i++) {
          if (andar === 0 && (i === 1 || i === 2)) continue;
          const x = -f.largura / 2 + (f.largura / 4) * (i + 0.5);
          const y = 1.6 + andar * 3.2;
          const m = this.r() < 0.55 ? mat('#ffd9a0', { emissive: '#ffb860', emissiveIntensity: 1.2 }) : mat('#2c3550', { rough: 0.2, metal: 0.3 });
          fg.add(caixa(1.4, 1.2, 0.1, mMoldura, x, y, 0.04));
          fg.add(caixa(1.2, 1.0, 0.12, m, x, y, 0.05));
        }
      fg.add(caixa(1.6, 2.4, 0.1, mPorta, 0, 1.2, 0.05));
      // varandinha do 1º andar
      fg.add(caixa(4, 0.12, 1, mat('#cfc6b8'), 0, 3.1, 0.5));
      for (let k = -9; k <= 9; k++) fg.add(caixa(0.04, 0.9, 0.04, mat('#2b2b2b', { metal: 0.6 }), k * 0.21, 3.6, 0.95));
      fg.add(caixa(4, 0.05, 0.05, mat('#2b2b2b', { metal: 0.6 }), 0, 4.05, 0.95));
      const placa = new THREE.Mesh(
        new THREE.PlaneGeometry(4.5, 1.1),
        new THREE.MeshBasicMaterial({ map: letreiro('PENSÃO DONA CIÇA', 'Quitinetes • Aluga-se • Paga adiantado', { fundo: '#fff5e1', cor: '#2b7a3d', borda: '#2b7a3d' }), toneMapped: false }),
      );
      placa.position.set(0, 2.55, 0.12);
      fg.add(placa);
    } else if (p.tipo === 'base_gcm') {
      fg.add(caixa(f.largura, 0.5, 0.06, mat('#1f3a68'), 0, 0.9, 0.03));
      fg.add(caixa(2.2, 2.4, 0.1, mat('#9ec5e8', { rough: 0.1, metal: 0.3, emissive: '#5c8fc4', emissiveIntensity: 0.5 }), 0, 1.2, 0.05));
      for (const s of [-1, 1]) {
        fg.add(caixa(1.6, 1.1, 0.12, mJanela, s * 3.2, 1.7, 0.05));
        fg.add(caixa(0.2, 0.2, 0.2, mat('#88b8ff', { emissive: '#4f8bff', emissiveIntensity: 2.5 }), s * 1.4, 2.7, 0.12));
      }
      const placa = new THREE.Mesh(
        new THREE.PlaneGeometry(6.5, 1.0),
        new THREE.MeshBasicMaterial({ map: letreiro('GUARDA MUNICIPAL', `Base da ${BAIRRO_NOME} • Disque Zé-Ajuda`, { fundo: '#1f3a68', cor: '#ffffff', borda: '#ffd43b' }), toneMapped: false }),
      );
      placa.position.set(0, 3.15, 0.12);
      fg.add(placa);
    }
  }

  /** Murinho na frente da casa, com vão do portão no meio. */
  private murinho(f: Fachada, afastamento: number, h: number, p: Predio): void {
    const meia = f.largura / 2;
    const vao = 0.8;
    const seed = p.id.length * 31 + p.x0;
    for (const [a, b] of [
      [-meia, -vao],
      [vao, meia],
    ]) {
      const [ax, az] = paraMundo(f, a, afastamento);
      const [bx, bz] = paraMundo(f, b, afastamento);
      this.muro(ax, az, bx, bz, h, seed + a, '#efe6d4');
    }
    // laterais do quintal
    for (const s of [-1, 1]) {
      const [ax, az] = paraMundo(f, s * meia, 0);
      const [bx, bz] = paraMundo(f, s * meia, afastamento);
      this.muro(ax, az, bx, bz, h, seed + s, '#efe6d4');
    }
  }

  /** Paredes ocas com vão de porta de aço (bar e mercadinho, frente sul). */
  private lojaOca(p: Predio, vaoX0: number, vaoX1: number, corDentro: string, opts: { rolo?: boolean; alturaVao?: number } = {}): void {
    const e = 0.3;
    const h = p.h;
    const mFora = mat(p.cor, { rough: 0.85 });
    const mDentro = mat(corDentro, { rough: 0.8 });
    const parede = (x0: number, x1: number, z0: number, z1: number, y0 = 0, y1 = h, colisor = true) => {
      const w = x1 - x0;
      const d = z1 - z0;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, y1 - y0, d), [mFora, mFora, mFora, mFora, mFora, mFora]);
      m.position.set((x0 + x1) / 2, H + (y0 + y1) / 2, (z0 + z1) / 2);
      m.castShadow = m.receiveShadow = true;
      this.add(m);
      if (colisor) this.fisica.addStaticBox(m.position.x, m.position.y, m.position.z, w / 2, (y1 - y0) / 2, d / 2);
    };
    parede(p.x0, p.x1, p.z0, p.z0 + e); // fundo
    parede(p.x0, p.x0 + e, p.z0, p.z1); // esquerda
    parede(p.x1 - e, p.x1, p.z0, p.z1); // direita
    parede(p.x0, vaoX0, p.z1 - e, p.z1); // frente esq.
    parede(vaoX1, p.x1, p.z1 - e, p.z1); // frente dir.
    parede(vaoX0, vaoX1, p.z1 - e, p.z1, opts.alturaVao ?? 3.0, h); // verga acima da porta
    // laje (com colisor: segura a câmera dentro da loja)
    const laje = caixa(p.x1 - p.x0 + 0.4, 0.25, p.z1 - p.z0 + 0.4, mat('#8a8178', { rough: 0.9 }), (p.x0 + p.x1) / 2, H + h + 0.12, (p.z0 + p.z1) / 2);
    this.add(laje);
    this.fisica.addStaticBox(laje.position.x, laje.position.y, laje.position.z, (p.x1 - p.x0) / 2 + 0.2, 0.125, (p.z1 - p.z0) / 2 + 0.2);
    // azulejo/barrado interno até 1,4 m
    const bx0 = p.x0 + e;
    const bx1 = p.x1 - e;
    const bz0 = p.z0 + e;
    const bz1 = p.z1 - e;
    const hb = 1.4;
    this.add(caixa(bx1 - bx0, hb, 0.02, mDentro, (bx0 + bx1) / 2, H + hb / 2, bz0 + 0.01));
    this.add(caixa(0.02, hb, bz1 - bz0, mDentro, bx0 + 0.01, H + hb / 2, (bz0 + bz1) / 2));
    this.add(caixa(0.02, hb, bz1 - bz0, mDentro, bx1 - 0.01, H + hb / 2, (bz0 + bz1) / 2));
    if (opts.rolo === false) return;
    // porta de aço enrolada em cima do vão
    const rolo = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, vaoX1 - vaoX0, 16), mat('#8c939d', { metal: 0.7, rough: 0.4 }));
    rolo.rotation.z = Math.PI / 2;
    rolo.position.set((vaoX0 + vaoX1) / 2, H + 2.75, p.z1 + 0.15);
    rolo.castShadow = true;
    this.add(rolo);
  }

  private bar(p: Predio): void {
    this.lojaOca(p, 11, 23, '#2f9e8f');
    const y = H;
    // piso vermelho e branco
    const tPiso = ladrilho('#b5332e', '#efe6d6', 8);
    tPiso.repeat.set(4, 3);
    const piso = new THREE.Mesh(new THREE.PlaneGeometry(p.x1 - p.x0 - 0.6, p.z1 - p.z0 - 0.6), new THREE.MeshStandardMaterial({ map: tPiso, roughness: 0.5 }));
    piso.rotation.x = -Math.PI / 2;
    piso.position.set((p.x0 + p.x1) / 2, y + 0.004, (p.z0 + p.z1) / 2);
    piso.receiveShadow = true;
    this.add(piso);

    // Letreiro na fachada
    const placa = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 1.15),
      new THREE.MeshBasicMaterial({ map: letreiro('BAR DO SÊO ZÉ', 'Cerveja estupidamente gelada desde 1987', { fundo: '#2b1a12', cor: '#ffcf4a', borda: '#ff6b3d' }), toneMapped: false }),
    );
    placa.position.set(17, y + 3.6, p.z1 + 0.02);
    this.add(placa);

    // Balcão
    const balcao = this.assets.visual('bar_balcao', () => {
      const g = new THREE.Group();
      g.add(caixa(9, 1.05, 0.7, mat('#6b3e26', { rough: 0.6 }), 0, 0.525, 0));
      g.add(caixa(9.2, 0.08, 0.85, mat('#a0522d', { rough: 0.35 }), 0, 1.09, 0));
      g.add(caixa(9, 0.12, 0.05, mat('#ffcf4a', { emissive: '#ff9f2a', emissiveIntensity: 0.8 }), 0, 0.9, 0.36));
      return g;
    });
    balcao.position.set(16.5, y, -19.45);
    this.add(balcao);
    this.fisica.addStaticBox(16.5, y + 0.56, -19.45, 4.6, 0.56, 0.43);
    // banquinhos
    for (let i = 0; i < 6; i++) {
      const x = 12.8 + i * 1.45;
      const b = this.assets.visual('banquinho', () => {
        const g = new THREE.Group();
        const assento = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.08, 14), mat('#c92a2a', { rough: 0.4 }));
        assento.position.y = 0.76;
        assento.castShadow = true;
        const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 8), mat('#adb5bd', { metal: 0.8, rough: 0.3 }));
        haste.position.y = 0.36;
        const pe = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.03, 14), mat('#adb5bd', { metal: 0.8, rough: 0.3 }));
        g.add(assento, haste, pe);
        return g;
      });
      b.position.set(x, y, -18.65);
      this.add(b);
      this.fisica.addStaticCylinder(x, y + 0.4, -18.65, 0.4, 0.2, true);
    }
    // Prateleira de garrafas atrás do balcão (instanciada)
    const prat = mat('#4a2c1d');
    for (const yy of [1.3, 1.85, 2.4]) this.add(caixa(9, 0.05, 0.35, prat, 16.5, y + yy, -23.5));
    this.fisica.addStaticBox(16.5, y + 1.5, -23.5, 4.5, 1.5, 0.2);
    const cores = ['#2f7d32', '#7a4a1e', '#c9a227', '#e9ecef', '#9b2226', '#1b4965'];
    const geo = new THREE.CylinderGeometry(0.045, 0.05, 0.32, 8);
    const inst = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.15, metalness: 0.1 }), 3 * 40);
    const m4 = new THREE.Matrix4();
    let k = 0;
    for (const yy of [1.3, 1.85, 2.4])
      for (let i = 0; i < 40; i++) {
        m4.makeTranslation(12.2 + i * 0.22, y + yy + 0.19, -23.45 + (this.r() - 0.5) * 0.1);
        inst.setMatrixAt(k, m4);
        inst.setColorAt(k++, new THREE.Color(cores[Math.floor(this.r() * cores.length)]));
      }
    this.add(inst);
    // Neon "CERVEJA GELADA" na parede do fundo
    const neon = new THREE.Mesh(
      new THREE.PlaneGeometry(4, 0.8),
      new THREE.MeshBasicMaterial({ map: letreiro('CERVEJA GELADA', null, { fundo: 'rgba(0,0,0,0)', cor: '#ff5fa2', w: 1024, h: 200 }), transparent: true, toneMapped: false }),
    );
    neon.position.set(16.5, y + 3.3, p.z0 + 0.32);
    this.add(neon);
    // Geladeira de cerveja
    this.add(caixa(1.3, 2, 0.8, mat('#f1f3f5', { rough: 0.3 }), 23.2, y + 1, -23.1));
    this.add(caixa(1.1, 1.5, 0.05, mat('#bfe3ff', { emissive: '#8fd0ff', emissiveIntensity: 0.9, rough: 0.05 }), 23.2, y + 1.1, -22.68));
    this.fisica.addStaticBox(23.2, y + 1, -23.1, 0.65, 1, 0.4);

    // Mesa de sinuca (as bolas, o taco e a mira ficam em MesaSinuca3D)
    const sinuca = this.assets.visual('sinuca_mesa', () => {
      const g = new THREE.Group();
      g.add(caixa(2.3, 0.65, 1.2, mat('#5a3420', { rough: 0.6 }), 0, 0.33, 0));
      g.add(caixa(2.6, 0.12, 1.5, mat('#6b3e26', { rough: 0.4 }), 0, 0.76, 0));
      g.add(caixa(2.36, 0.04, 1.26, mat('#1e7a46', { rough: 0.95 }), 0, 0.83, 0));
      // as bolas são objetos à parte (MesaSinuca3D), animadas pela simulação
      return g;
    });
    sinuca.position.set(18.5, y, -15.2);
    this.add(sinuca);
    this.fisica.addStaticBox(18.5, y + 0.43, -15.2, 1.3, 0.43, 0.75);
    // luminária da sinuca
    const lum = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.5, 0.3, 16, 1, true), mat('#2f9e44', { rough: 0.5 }));
    lum.position.set(18.5, y + 2.6, -15.2);
    (lum.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    this.add(lum);
    this.add(caixa(0.3, 0.05, 0.3, mat('#fff2c0', { emissive: '#fff0c0', emissiveIntensity: 3 }), 18.5, y + 2.46, -15.2));

    // TV na parede direita
    const tv = this.assets.visual('tv_bar', () => {
      const g = new THREE.Group();
      g.add(caixa(1.9, 1.1, 0.1, mat('#111', { rough: 0.3 }), 0, 0, 0));
      const tela = new THREE.Mesh(new THREE.PlaneGeometry(1.76, 0.99), new THREE.MeshBasicMaterial({ map: telaTV(), toneMapped: false }));
      tela.position.z = 0.055;
      tela.name = 'tela';
      g.add(tela);
      return g;
    });
    tv.position.set(p.x1 - 0.4, y + 2.7, -15.5);
    tv.rotation.y = -Math.PI / 2;
    this.add(tv);
    this.tela = tv.getObjectByName('tela') as THREE.Mesh;

    // Jukebox
    const juke = this.assets.visual('jukebox', () => {
      const g = new THREE.Group();
      g.add(caixa(0.9, 1.5, 0.6, mat('#7a1f3d', { rough: 0.4 }), 0, 0.75, 0));
      const topo = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.6, 20, 1, false, 0, Math.PI), mat('#ffb703', { emissive: '#ff8800', emissiveIntensity: 1.6 }));
      topo.rotation.set(0, -Math.PI / 2, Math.PI / 2);
      topo.rotation.set(Math.PI / 2, 0, 0);
      topo.position.y = 1.5;
      g.add(topo);
      g.add(caixa(0.6, 0.4, 0.05, mat('#9bf6ff', { emissive: '#4cc9f0', emissiveIntensity: 1.4 }), 0, 1.05, 0.31));
      return g;
    });
    juke.position.set(p.x0 + 0.75, y, -20.6);
    juke.rotation.y = Math.PI / 2;
    this.add(juke);
    this.fisica.addStaticBox(p.x0 + 0.75, y + 0.9, -20.6, 0.3, 0.9, 0.45);

    // Porta do banheiro
    this.add(caixa(0.08, 2.1, 0.95, mat('#2f6b9a'), p.x0 + 0.34, y + 1.05, -22.7));
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.3), new THREE.MeshBasicMaterial({ map: letreiro('BANHEIRO', null, { fundo: '#ffffff', cor: '#2f6b9a', w: 512, h: 160 }) }));
    ban.position.set(p.x0 + 0.39, y + 2.35, -22.7);
    ban.rotation.y = Math.PI / 2;
    this.add(ban);

    // Luzes do bar (âmbar, quentes)
    for (const [lx, lz] of [
      [12.5, -15],
      [16.5, -20.5],
      [21.5, -13.5],
    ]) {
      const l = new THREE.PointLight('#ffad5c', 26, 13, 1.5);
      l.position.set(lx, y + 3.5, lz);
      this.add(l);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), mat('#fff2c0', { emissive: '#ffcc80', emissiveIntensity: 4 }));
      lamp.position.copy(l.position).add(new THREE.Vector3(0, 0.15, 0));
      this.add(lamp);
      this.add(caixa(0.02, 0.5, 0.02, mat('#222'), lx, y + 3.95, lz));
    }
    this.botecoBrasileiro(p);
  }

  /** Cara de boteco brasileiro: azulejo, bandeirinhas, bandeira, flâmulas, cardápio de giz, salgados e ventilador. */
  private botecoBrasileiro(p: Predio): void {
    const y = H;
    const e = 0.3;
    const ix0 = p.x0 + e;
    const ix1 = p.x1 - e;
    const iz0 = p.z0 + e;
    const iz1 = p.z1 - e;
    const hb = 1.4;
    // azulejo português no barrado (sobre a pintura antiga)
    const az = (larg: number, x: number, z: number, rotY: number) => {
      const t = azulejo();
      t.repeat.set(larg / 0.35, hb / 0.35);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(larg, hb), new THREE.MeshStandardMaterial({ map: t, roughness: 0.25, metalness: 0.05 }));
      m.position.set(x, y + hb / 2, z);
      m.rotation.y = rotY;
      this.add(m);
      // filete de acabamento em cima
      const f = caixa(larg, 0.05, 0.03, mat('#1f4e9c'), 0, 0, 0);
      f.position.set(x, y + hb + 0.02, z);
      f.rotation.y = rotY;
      this.add(f);
    };
    az(ix1 - ix0, (ix0 + ix1) / 2, iz0 + 0.03, 0);
    az(iz1 - iz0, ix0 + 0.03, (iz0 + iz1) / 2, Math.PI / 2);
    az(iz1 - iz0, ix1 - 0.03, (iz0 + iz1) / 2, -Math.PI / 2);
    az(11 - ix0, (ix0 + 11) / 2, iz1 - 0.03, Math.PI);
    az(ix1 - 23, (23 + ix1) / 2, iz1 - 0.03, Math.PI);

    const quadro = (tex: THREE.Texture, w: number, h: number, x: number, yy: number, z: number, rotY: number, transp = false) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, transparent: transp, side: THREE.DoubleSide }));
      m.position.set(x, y + yy, z);
      m.rotation.y = rotY;
      this.add(m);
      return m;
    };
    // bandeira do Brasil e flâmulas dos times do bairro (fictícios) na parede da esquerda
    quadro(bandeiraBrasil(), 1.5, 1.05, ix0 + 0.04, 2.55, -16.6, Math.PI / 2);
    quadro(flamula('CAJU FC', '#ffd43b', '#c92a2a'), 0.5, 0.75, ix0 + 0.04, 2.7, -14.6, Math.PI / 2, true);
    quadro(flamula('SIRI EC', '#1c7ed6', '#ffffff'), 0.5, 0.75, ix0 + 0.04, 2.7, -13.6, Math.PI / 2, true);
    // cardápio de giz na parede da direita
    quadro(
      quadroNegro('CARDÁPIO', ['Cerveja 600ml ....... 9,00', 'Caninha (dose) ....... 4,00', 'Espetinho ............. 7,00', 'Caldinho de feijão .. 6,00', 'Amendoim .............. 3,00']),
      1.7,
      1.2,
      ix1 - 0.04,
      2.2,
      -20.6,
      -Math.PI / 2,
    );
    // plaquinhas clássicas
    const placa = (txt: string, sub: string | null, w: number, x: number, yy: number, z: number, rotY: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.32), new THREE.MeshBasicMaterial({ map: letreiro(txt, sub, { fundo: '#fff8e1', cor: '#c92a2a', borda: '#2b2b2b', w: 640, h: 205 }), toneMapped: false }));
      m.position.set(x, y + yy, z);
      m.rotation.y = rotY;
      this.add(m);
    };
    placa('FIADO SÓ AMANHÃ', null, 1.6, 17, 3.55, iz1 - 0.04, Math.PI);
    placa('PROIBIDO', 'falar de política e de time aqui dentro', 1.1, ix0 + 0.04, 1.9, -19.2, Math.PI / 2);
    placa('PAGOU, BEBEU', 'aceitamos B$ e pix do bairro', 1.0, ix1 - 0.04, 2.95, -18.6, -Math.PI / 2);

    // no balcão: estufa de salgados, filtro de barro e garrafa de caninha com ervas
    const topo = y + 1.13;
    const est = estufaSalgados();
    est.position.set(13.6, topo, -19.5);
    this.add(est);
    const filtro = filtroDeBarro();
    filtro.position.set(20.4, topo, -19.55);
    this.add(filtro);
    const pinga = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.42, 12), new THREE.MeshStandardMaterial({ color: '#d9a441', transparent: true, opacity: 0.75, roughness: 0.1 }));
    pinga.position.set(19.6, topo + 0.21, -19.5);
    this.add(pinga);
    this.add(caixa(0.05, 0.35, 0.05, mat('#2f9e44'), 19.6, topo + 0.2, -19.5));

    // bandeirinhas de São João cruzando o teto
    const yt = y + p.h - 0.25;
    for (const [a, b] of [
      [new THREE.Vector3(ix0, yt, iz1 - 0.5), new THREE.Vector3(ix1, yt, iz0 + 3.5)],
      [new THREE.Vector3(ix0, yt, iz0 + 3.5), new THREE.Vector3(ix1, yt, iz1 - 0.5)],
      [new THREE.Vector3(ix0, yt, (iz0 + iz1) / 2), new THREE.Vector3(ix1, yt, (iz0 + iz1) / 2)],
    ])
      this.add(bandeirinhas(a, b, 0.4));

    // ventiladores de teto girando (fora do grupo mesclado)
    for (const [vx, vz] of [
      [13, -14.5],
      [20, -14.5],
    ]) {
      const v = ventilador();
      v.base.position.set(vx, y + p.h, vz);
      this.add(v.base);
      v.pas.position.set(vx, y + p.h - 0.55, vz);
      this.scene.add(v.pas);
      this.pas.push(v.pas);
    }
  }

  private areaExternaBar(): void {
    const a = BAR_AREA_EXTERNA;
    const cimento = caixa(a.x1 - a.x0, 0.02, a.z1 - a.z0, mat('#8f8578', { rough: 0.9 }), (a.x0 + a.x1) / 2, H + 0.01, (a.z0 + a.z1) / 2);
    cimento.castShadow = false;
    this.add(cimento);
    const len = a.x1 - a.x0 + 0.4;
    const t = listras('#d62828', '#f8f1e5');
    t.repeat.set(len / 2, 1);
    const prof = a.z1 - a.z0;
    const caida = 0.4;
    const toldo = new THREE.Mesh(new THREE.PlaneGeometry(len, Math.hypot(prof, caida)), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.8 }));
    toldo.rotation.x = -Math.PI / 2 + Math.atan2(caida, prof);
    toldo.position.set((a.x0 + a.x1) / 2, H + 3.0 - caida / 2, (a.z0 + a.z1) / 2);
    toldo.castShadow = true;
    toldo.receiveShadow = true;
    this.add(toldo);
    // colisor fino do toldo (segura a câmera; dá para bater a cabeça pulando)
    this.fisica.addStaticBox((a.x0 + a.x1) / 2, H + 2.82, (a.z0 + a.z1) / 2, len / 2, 0.04, prof / 2);
    // babado do toldo
    const bab = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.3), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide }));
    bab.position.set((a.x0 + a.x1) / 2, H + 2.45, a.z1);
    this.add(bab);
    for (const x of [a.x0 + 0.2, a.x1 - 0.2]) {
      this.add(caixa(0.07, 2.6, 0.07, mat('#c0c4c8', { metal: 0.7, rough: 0.3 }), x, H + 1.3, a.z1));
      this.fisica.addStaticBox(x, H + 1.3, a.z1, 0.05, 1.3, 0.05, 0, true);
    }
    // Varal de lâmpadas (gambiarra de festa)
    const n = 26;
    const geo = new THREE.SphereGeometry(0.06, 8, 6);
    const cores = ['#ffd166', '#ff6b6b', '#4cc9f0', '#80ed99', '#ffffff'];
    const inst = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ toneMapped: false }), n);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const x = a.x0 + 0.2 + u * (len - 0.8);
      const sag = Math.sin(((u * 3) % 1) * Math.PI) * 0.25;
      m4.makeTranslation(x, H + 2.42 - sag, a.z1 + 0.05);
      inst.setMatrixAt(i, m4);
      inst.setColorAt(i, new THREE.Color(cores[i % cores.length]).multiplyScalar(2.2));
    }
    this.add(inst);
    // bandeirinhas também do lado de fora, debaixo do toldo
    this.add(bandeirinhas(new THREE.Vector3(a.x0 + 0.2, H + 2.75, a.z0 + 1), new THREE.Vector3(a.x1 - 0.2, H + 2.75, a.z0 + 1), 0.3));
    this.add(bandeirinhas(new THREE.Vector3(a.x0 + 0.2, H + 2.6, a.z1 - 0.6), new THREE.Vector3(a.x1 - 0.2, H + 2.6, a.z1 - 0.6), 0.3));
    // cavalete de giz na calçada
    const cav = this.assets.visual('cavalete', () => {
      const g = new THREE.Group();
      const tex = quadroNegro('HOJE TEM', ['Forró pé de serra', 'Caldinho no capricho', 'Jogo na TV', 'Cerveja gelada']);
      for (const s of [-1, 1]) {
        const q = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.05), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.9 }));
        q.position.set(0, 0.55, s * 0.17);
        q.rotation.x = s * 0.3;
        q.rotation.y = s > 0 ? 0 : Math.PI;
        g.add(q);
      }
      return g;
    });
    cav.position.set(a.x0 - 0.9, H, a.z1 - 0.4);
    this.add(cav);
    this.fisica.addStaticBox(a.x0 - 0.9, H + 0.5, a.z1 - 0.4, 0.38, 0.5, 0.3);
    const l = new THREE.PointLight('#ffb36b', 22, 12, 1.5);
    l.position.set((a.x0 + a.x1) / 2, H + 2.3, (a.z0 + a.z1) / 2);
    this.add(l);
  }

  private mercadinho(p: Predio): void {
    this.lojaOca(p, -19, -12, '#dfe7ec');
    const y = H;
    const tPiso = ladrilho('#e9ecef', '#ced4da', 8);
    tPiso.repeat.set(3, 3);
    const piso = new THREE.Mesh(new THREE.PlaneGeometry(p.x1 - p.x0 - 0.6, p.z1 - p.z0 - 0.6), new THREE.MeshStandardMaterial({ map: tPiso, roughness: 0.4 }));
    piso.rotation.x = -Math.PI / 2;
    piso.position.set((p.x0 + p.x1) / 2, y + 0.004, (p.z0 + p.z1) / 2);
    piso.receiveShadow = true;
    this.add(piso);
    const placa = new THREE.Mesh(
      new THREE.PlaneGeometry(7.5, 1.1),
      new THREE.MeshBasicMaterial({ map: letreiro('MERCADINHO ARRETADO', 'Tem de tudo • Fiado só amanhã', { fundo: '#ffe066', cor: '#c92a2a', borda: '#c92a2a' }), toneMapped: false }),
    );
    placa.position.set(-15.5, y + 3.5, p.z1 + 0.02);
    this.add(placa);

    // Prateleiras com produtos (instanciados)
    const cores = ['#e03131', '#1c7ed6', '#f59f00', '#2b8a3e', '#ae3ec9', '#f8f9fa', '#fd7e14'];
    const prods = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.24, 0.14), new THREE.MeshStandardMaterial({ roughness: 0.6 }), 3 * 2 * 3 * 30);
    const m4 = new THREE.Matrix4();
    let k = 0;
    for (const zz of [-17.5, -14.5, -11.8]) {
      const x0 = -20.8;
      const x1 = -13.8;
      this.add(caixa(x1 - x0, 1.8, 0.6, mat('#adb5bd', { metal: 0.5, rough: 0.5 }), (x0 + x1) / 2, y + 0.9, zz));
      this.fisica.addStaticBox((x0 + x1) / 2, y + 0.9, zz, (x1 - x0) / 2, 0.9, 0.3);
      for (const lado of [-1, 1])
        for (const yy of [0.5, 1.0, 1.5])
          for (let i = 0; i < 30; i++) {
            m4.makeTranslation(x0 + 0.2 + i * 0.22, y + yy + 0.13, zz + lado * 0.33);
            prods.setMatrixAt(k, m4);
            prods.setColorAt(k++, new THREE.Color(cores[Math.floor(this.r() * cores.length)]));
          }
    }
    this.add(prods);
    // Freezer (gelo, sorvete) e caixa registradora
    this.add(caixa(0.9, 0.95, 4, mat('#f8f9fa', { rough: 0.3 }), -10.0, y + 0.48, -16.5));
    this.add(caixa(0.8, 0.05, 3.8, mat('#bfe3ff', { emissive: '#8fd0ff', emissiveIntensity: 0.7, rough: 0.05 }), -10.0, y + 0.97, -16.5));
    this.fisica.addStaticBox(-10.0, y + 0.48, -16.5, 0.45, 0.48, 2);
    this.add(caixa(1.6, 1.0, 0.7, mat('#6b3e26'), -10.6, y + 0.5, -10.2));
    this.add(caixa(0.4, 0.3, 0.35, mat('#212529'), -10.4, y + 1.15, -10.2));
    this.fisica.addStaticBox(-10.6, y + 0.5, -10.2, 0.8, 0.5, 0.35);
    // Luz fria de mercadinho (tubos fluorescentes)
    for (const zz of [-17, -12]) {
      this.add(caixa(3, 0.06, 0.12, mat('#ffffff', { emissive: '#e6f4ff', emissiveIntensity: 3 }), -15.5, y + 3.8, zz));
      const l = new THREE.PointLight('#e6f2ff', 20, 12, 1.5);
      l.position.set(-15.5, y + 3.5, zz);
      this.add(l);
    }
  }

  // ───────────────────────────── praça ─────────────────────────────
  private praca(): void {
    const p = PRACA;
    const w = p.x1 - p.x0;
    const d = p.z1 - p.z0;
    // pedra portuguesa amarela, como na praça do farol
    const t = ladrilho('#e9b43c', '#d99d2b', 10);
    t.repeat.set(w / 4, d / 4);
    const piso = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
    piso.rotation.x = -Math.PI / 2;
    piso.position.set((p.x0 + p.x1) / 2, H + 0.006, (p.z0 + p.z1) / 2);
    piso.receiveShadow = true;
    this.add(piso);
    // canteiros de grama
    const grama = mat('#2f6b34', { rough: 1 });
    for (const [gx, gz, gw, gd] of [
      [12, 25.5, 5, 4],
      [34.5, 26, 4.5, 3.5],
      [35, 10.5, 3, 2.4],
    ]) {
      // canteiro de terra/grama com meio-fio branco
      this.add(caixa(gw + 0.3, 0.16, gd + 0.3, mat('#f1efe8', { rough: 0.8 }), gx, H + 0.08, gz));
      const c = caixa(gw, 0.18, gd, grama, gx, H + 0.09, gz);
      c.castShadow = false;
      this.add(c);
    }

    this.farol();
    this.pergola();
    const placa = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 0.9),
      new THREE.MeshBasicMaterial({ map: letreiro(PRACA_NOME.toUpperCase(), `${BAIRRO_NOME} • Desde quando o mar era aqui perto`, { fundo: '#1b4332', cor: '#ffffff', borda: '#d4af37' }), toneMapped: false }),
    );
    placa.position.set(19, H + 1.6, p.z0 + 0.2);
    this.add(placa);
    for (const s of [-1, 1]) this.add(caixa(0.08, 1.2, 0.08, mat('#333'), 19 + s * 1.6, H + 0.6, p.z0 + 0.15));

    // Bancos
    const bancos: [number, number, number][] = [
      [15.5, 12.6, 0],
      [21.5, 12.6, 0],
      [20.5, 25.8, Math.PI],
      [27, 26.2, Math.PI],
      [11.4, 17.5, Math.PI / 2],
      [23.2, 17.5, -Math.PI / 2],
    ];
    for (const [bx, bz, rot] of bancos) {
      // banco da praça do farol: pés de concreto e assento de madeira pintado de amarelo (e rabiscado)
      const b = this.assets.visual('banco_praca', () => {
        const g = new THREE.Group();
        const concreto = mat('#c9c0b1', { rough: 0.95 });
        const tampo = new THREE.MeshStandardMaterial({ map: muroPichado(77, '#e6c75a'), roughness: 0.8 });
        g.add(caixa(1.9, 0.12, 0.52, tampo, 0, 0.46, 0));
        g.add(caixa(1.9, 0.5, 0.08, tampo, 0, 0.8, -0.24));
        for (const s of [-1, 1]) g.add(caixa(0.35, 0.4, 0.4, concreto, s * 0.62, 0.2, 0));
        return g;
      });
      b.position.set(bx, H, bz);
      b.rotation.y = rot;
      this.add(b);
      this.fisica.addStaticBox(bx, H + 0.3, bz, 0.9, 0.3, 0.25, rot);
    }

    // Cajueiros
    const arvores: [number, number][] = [
      [11.5, 12],
      [35, 10.5],
      [11, 26.5],
      [35, 26.5],
      [26, 26.8],
      [18, 10.3],
    ];
    for (const [ax, az] of arvores) {
      const s = 0.85 + this.r() * 0.4;
      const a = this.assets.visual('arvore_cajueiro', () => {
        const g = new THREE.Group();
        const tronco = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 2.4, 8), mat('#5c3d2e', { rough: 1 }));
        tronco.position.y = 1.2;
        tronco.rotation.z = 0.12;
        tronco.castShadow = true;
        g.add(tronco);
        const folha = mat('#2d6a4f', { rough: 0.9 });
        for (const [fx, fy, fz, fr] of [
          [0, 3.0, 0, 1.5],
          [0.9, 2.7, 0.3, 1.0],
          [-0.8, 2.8, -0.3, 1.1],
          [0.2, 3.5, -0.6, 0.9],
        ]) {
          const b = new THREE.Mesh(new THREE.IcosahedronGeometry(fr, 1), folha);
          b.position.set(fx, fy, fz);
          b.castShadow = true;
          g.add(b);
        }
        // cajus!
        for (let i = 0; i < 6; i++) {
          const c = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), mat(i % 2 ? '#ff6b35' : '#ffd23f', { emissive: '#331100', emissiveIntensity: 0.2 }));
          c.position.set(Math.cos(i) * 1.3, 2.4 + (i % 3) * 0.3, Math.sin(i) * 1.3);
          g.add(c);
        }
        return g;
      });
      a.position.set(ax, H, az);
      a.scale.setScalar(s);
      a.rotation.y = this.r() * Math.PI * 2;
      this.add(a);
      this.fisica.addStaticCylinder(ax, H + 1.2, az, 1.2, 0.26 * s, true);
      this.fisica.addCameraBlocker(ax, H + 3.0 * s, az, 1.5 * s);
    }

    // Barraca do churrasquinho
    const { x: cx, z: cz } = CHURRASQUINHO;
    const barraca = this.assets.visual('barraca_churrasquinho', () => {
      const g = new THREE.Group();
      g.add(caixa(1.6, 0.9, 0.7, mat('#8b5a2b'), 0, 0.45, 0));
      const churrasqueira = caixa(1.1, 0.15, 0.4, mat('#333', { metal: 0.6 }), 0, 0.98, 0);
      g.add(churrasqueira);
      const brasa = caixa(1.0, 0.04, 0.32, mat('#ff4d00', { emissive: '#ff3300', emissiveIntensity: 3 }), 0, 1.06, 0);
      brasa.name = 'brasa';
      g.add(brasa);
      for (let i = 0; i < 7; i++) {
        const esp = caixa(0.04, 0.04, 0.5, mat('#7a3e1d'), -0.45 + i * 0.15, 1.12, 0);
        g.add(esp);
      }
      for (const [px, pz] of [
        [-0.85, -0.4],
        [0.85, -0.4],
        [-0.85, 0.4],
        [0.85, 0.4],
      ])
        g.add(caixa(0.05, 2.1, 0.05, mat('#bbb', { metal: 0.6 }), px, 1.05, pz));
      const lona = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.2), new THREE.MeshStandardMaterial({ map: listras('#1c7ed6', '#ffffff'), side: THREE.DoubleSide }));
      lona.rotation.x = -Math.PI / 2;
      lona.position.y = 2.12;
      g.add(lona);
      const placa = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.4), new THREE.MeshBasicMaterial({ map: letreiro('ESPETINHO DO TONHO', 'Carne • Frango • Queijo coalho', { fundo: '#ffffff', cor: '#c92a2a', w: 768, h: 200 }), toneMapped: false }));
      placa.position.set(0, 0.55, 0.36);
      g.add(placa);
      return g;
    });
    barraca.position.set(cx, H, cz);
    barraca.rotation.y = Math.PI;
    this.add(barraca);
    this.brasas = barraca.getObjectByName('brasa') as THREE.Mesh | null;
    this.fisica.addStaticBox(cx, H + 0.5, cz, 0.8, 0.5, 0.35);
    const lb = new THREE.PointLight('#ff7a2e', 8, 5, 1.6);
    lb.position.set(cx, H + 1.4, cz);
    this.add(lb);
    // fumaça
    const tf = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d')!;
      const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grd.addColorStop(0, 'rgba(220,220,230,0.5)');
      grd.addColorStop(1, 'rgba(220,220,230,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    })();
    for (let i = 0; i < 14; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tf, transparent: true, depthWrite: false, opacity: 0.5 }));
      this.add(s);
      this.fumaca.push({ s, t: i / 14 });
    }
  }

  /** O farol no meio da praça, com os anéis coloridos pintados no chão em volta. */
  private farol(): void {
    const { x, z } = FAROL;
    // anéis coloridos (de dentro para fora) e o miolo de terra/grama da base
    const aneis: [number, number, string][] = [
      [0, 4.5, '#7d6b52'],
      [4.5, 4.9, '#4dabf7'],
      [4.9, 5.3, '#f06595'],
      [5.3, 5.7, '#ffd43b'],
      [5.7, 6.1, '#ff6b2c'],
    ];
    aneis.forEach(([r0, r1, cor], i) => {
      const geo = r0 === 0 ? new THREE.CircleGeometry(r1, 48) : new THREE.RingGeometry(r0, r1, 64);
      const m = new THREE.MeshStandardMaterial({ color: cor, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1 - i, polygonOffsetUnits: -1 - i });
      const a = new THREE.Mesh(geo, m);
      a.rotation.x = -Math.PI / 2;
      a.position.set(x, H + 0.012 + i * 0.002, z);
      a.receiveShadow = true;
      this.add(a);
    });
    const farol = this.assets.visual('farol', criarFarol);
    farol.position.set(x, H, z);
    this.add(farol);
    // colisores: as 8 pernas no chão e a coluna do meio
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.fisica.addStaticCylinder(x + Math.cos(a) * 4.0, H + 0.9, z + Math.sin(a) * 4.0, 0.9, 0.14, true);
    }
    this.fisica.addStaticCylinder(x, H + 2.5, z, 2.5, 0.25, true);
    // facho girando lá em cima (fora do grupo estático)
    this.facho = criarFacho();
    this.facho.position.set(x, H + ALTURA_LANTERNA, z);
    this.scene.add(this.facho);
    // refletor embaixo do disco, iluminando a base
    const l = new THREE.PointLight('#ffe2b0', 26, 13, 1.5);
    l.position.set(x, H + 4.4, z);
    this.add(l);
  }

  /** Pérgola de ferro vermelha da praça. */
  private pergola(): void {
    const { x, z } = PERGOLA;
    const g = this.assets.visual('pergola', () => {
      const g = new THREE.Group();
      const vermelho = mat('#d6336c', { rough: 0.5, metal: 0.3 });
      const w = 3.4;
      const d = 2.6;
      const h = 2.7;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(caixa(0.12, h, 0.12, vermelho, (sx * w) / 2, h / 2, (sz * d) / 2));
      for (const sz of [-1, 1]) g.add(caixa(w + 0.5, 0.16, 0.1, vermelho, 0, h, (sz * d) / 2));
      for (let i = 0; i < 9; i++) g.add(caixa(0.07, 0.1, d + 0.5, vermelho, -w / 2 + (i * w) / 8, h + 0.13, 0));
      return g;
    });
    g.position.set(x, H, z);
    this.add(g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.fisica.addStaticCylinder(x + sx * 1.7, H + 1.35, z + sz * 1.3, 1.35, 0.08, true);
  }

  /** Xê Music Bar: casa de show com paredão rosa, ripado preto, palco, sinuca e balcão de paletes. */
  private xe(p: Predio): void {
    const vao0 = 33.6;
    const vao1 = 36.4;
    this.lojaOca(p, vao0, vao1, '#1b1b22', { rolo: false, alturaVao: 2.8 });
    const y = H;
    const e = 0.3;
    const ix0 = p.x0 + e;
    const ix1 = p.x1 - e;
    const iz0 = p.z0 + e;
    const iz1 = p.z1 - e;
    const cxI = (ix0 + ix1) / 2;
    const czI = (iz0 + iz1) / 2;
    const preto = mat('#17171c', { rough: 0.9 });

    // ── fachada ──
    // ripado preto por cima do paredão rosa (passa um pouco da laje)
    this.add(caixa(p.x1 - p.x0, 2.1, 0.06, mat('#111114', { rough: 0.9 }), (p.x0 + p.x1) / 2, y + 3.95, p.z1 + 0.04));
    const nRipas = Math.floor((p.x1 - p.x0) / 0.24);
    const ripa = mat('#2a2a30', { rough: 0.8 });
    for (let i = 0; i < nRipas; i++) this.add(caixa(0.1, 2.1, 0.06, ripa, p.x0 + 0.12 + i * 0.24, y + 3.95, p.z1 + 0.1));
    // portas pretas (duas fechadas e o portão grande aberto)
    for (const dx of [30.3, 39.2]) {
      this.add(caixa(0.95, 2.15, 0.08, preto, dx, y + 1.08, p.z1 + 0.05));
      this.add(caixa(0.06, 0.06, 0.06, mat('#888', { metal: 0.8 }), dx + 0.35, y + 1.05, p.z1 + 0.11));
    }
    // folhas do portão grande, abertas encostadas na parede
    for (const dx of [vao0 - 0.75, vao1 + 0.75]) this.add(caixa(1.4, 2.8, 0.06, preto, dx, y + 1.4, p.z1 + 0.05));
    this.add(caixa(vao1 - vao0 + 0.3, 0.15, 0.1, preto, (vao0 + vao1) / 2, y + 2.85, p.z1 + 0.05));
    // logo redondo
    const logo = new THREE.Mesh(new THREE.CircleGeometry(0.85, 40), new THREE.MeshBasicMaterial({ map: logoXe(), transparent: true, toneMapped: false }));
    logo.position.set(36.6, y + 3.85, p.z1 + 0.16);
    this.add(logo);
    this.add(caixa(0.25, 0.08, 0.3, mat('#fff2c0', { emissive: '#ffd27a', emissiveIntensity: 3 }), 36.6, y + 4.85, p.z1 + 0.3));
    // arandelas sobre as portas
    for (const lx of [30.3, 35, 39.2]) this.add(caixa(0.3, 0.1, 0.12, mat('#fff2c0', { emissive: '#ffc061', emissiveIntensity: 2.5 }), lx, y + 2.6, p.z1 + 0.12));

    // ── dentro ──
    // paredes pretas até o teto e forro branco
    this.add(caixa(ix1 - ix0, p.h, 0.02, preto, cxI, y + p.h / 2, iz0 + 0.02));
    this.add(caixa(0.02, p.h, iz1 - iz0, preto, ix0 + 0.02, y + p.h / 2, czI));
    this.add(caixa(0.02, p.h, iz1 - iz0, preto, ix1 - 0.02, y + p.h / 2, czI));
    this.add(caixa(vao0 - ix0, p.h, 0.02, preto, (ix0 + vao0) / 2, y + p.h / 2, iz1 - 0.02));
    this.add(caixa(ix1 - vao1, p.h, 0.02, preto, (vao1 + ix1) / 2, y + p.h / 2, iz1 - 0.02));
    const forro = new THREE.Mesh(new THREE.PlaneGeometry(ix1 - ix0, iz1 - iz0), new THREE.MeshStandardMaterial({ map: ladrilho('#d9d9de', '#c8c8ce', 6), roughness: 0.9 }));
    forro.rotation.x = Math.PI / 2;
    forro.position.set(cxI, y + p.h - 0.04, czI);
    this.add(forro);
    const piso = new THREE.Mesh(new THREE.PlaneGeometry(ix1 - ix0, iz1 - iz0), new THREE.MeshStandardMaterial({ color: '#34323a', roughness: 0.7 }));
    piso.rotation.x = -Math.PI / 2;
    piso.position.set(cxI, y + 0.005, czI);
    piso.receiveShadow = true;
    this.add(piso);

    // palco no fundo, com degrau
    const pz0 = iz0;
    const pz1 = iz0 + 2.9;
    const px0 = ix0 + 0.6;
    const px1 = 38.0;
    this.add(caixa(px1 - px0, 0.5, pz1 - pz0, mat('#26252c', { rough: 0.6 }), (px0 + px1) / 2, y + 0.25, (pz0 + pz1) / 2));
    this.fisica.addStaticBox((px0 + px1) / 2, y + 0.25, (pz0 + pz1) / 2, (px1 - px0) / 2, 0.25, (pz1 - pz0) / 2);
    this.add(caixa(4.5, 0.25, 0.45, mat('#3a3842'), 33, y + 0.125, pz1 + 0.22));
    this.fisica.addStaticBox(33, y + 0.125, pz1 + 0.22, 2.25, 0.125, 0.22);
    const yp = y + 0.5;
    // cortina, treliça de luz e refletores coloridos
    this.add(caixa(px1 - px0, 3.6, 0.05, mat('#3d0c18', { rough: 1 }), (px0 + px1) / 2, yp + 1.8, pz0 + 0.08));
    this.add(caixa(px1 - px0, 0.25, 0.25, preto, (px0 + px1) / 2, y + 4.0, pz1 - 0.2));
    for (const tx of [px0 + 0.15, px1 - 0.15]) this.add(caixa(0.25, 4.0, 0.25, preto, tx, y + 2.0, pz1 - 0.2));
    for (let i = 0; i < 6; i++) {
      const cor = i % 2 ? '#4c6ef5' : '#cc5de8';
      this.add(caixa(0.25, 0.25, 0.3, mat(cor, { emissive: cor, emissiveIntensity: 3 }), px0 + 1 + i * 1.4, y + 3.75, pz1 - 0.2));
    }
    // bateria
    const bat = this.assets.visual('bateria', () => {
      const g = new THREE.Group();
      const casco = mat('#9c1c2c', { rough: 0.35, metal: 0.2 });
      const pele = mat('#f1f1ea', { rough: 0.7 });
      const cromo = mat('#c9ced6', { metal: 0.9, rough: 0.25 });
      const bumbo = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.4, 20), [casco, pele, pele]);
      bumbo.rotation.x = Math.PI / 2;
      bumbo.position.y = 0.33;
      g.add(bumbo);
      for (const [tx, ty, tz, tr] of [
        [-0.35, 0.62, 0.2, 0.17],
        [0.12, 0.78, -0.05, 0.13],
        [-0.12, 0.8, -0.05, 0.13],
        [0.5, 0.5, 0.15, 0.2],
      ]) {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(tr, tr, 0.16, 16), [casco, pele, pele]);
        t.position.set(tx, ty, tz);
        g.add(t);
      }
      for (const [cx, cy, cz] of [
        [-0.6, 1.15, -0.1],
        [0.65, 1.25, -0.15],
      ]) {
        const prato = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.015, 20), mat('#d4a72c', { metal: 0.9, rough: 0.3 }));
        prato.position.set(cx, cy, cz);
        prato.rotation.z = 0.15;
        g.add(prato);
        g.add(caixa(0.025, cy, 0.025, cromo, cx, cy / 2, cz));
      }
      const banco = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 12), mat('#111'));
      banco.position.set(0, 0.5, -0.6);
      g.add(banco);
      g.add(caixa(0.04, 0.5, 0.04, cromo, 0, 0.25, -0.6));
      return g;
    });
    bat.position.set(32.6, yp, pz0 + 1.3);
    this.add(bat);
    // caixas de som / amplificadores
    for (const ax of [px0 + 0.6, px1 - 0.6]) {
      this.add(caixa(0.8, 1.3, 0.55, mat('#141418', { rough: 0.6 }), ax, yp + 0.65, pz0 + 0.55));
      this.add(caixa(0.7, 1.1, 0.02, mat('#2c2c33', { rough: 1 }), ax, yp + 0.65, pz0 + 0.84));
    }
    // pedestais de microfone
    for (const mx of [30.6, 35.2]) {
      this.add(caixa(0.025, 1.5, 0.025, mat('#222', { metal: 0.6 }), mx, yp + 0.75, pz1 - 0.5));
      const mic = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), mat('#999', { metal: 0.8 }));
      mic.position.set(mx, yp + 1.55, pz1 - 0.45);
      this.add(mic);
    }

    // balcão de paletes com fita de LED (lado direito)
    const balcao = this.assets.visual('balcao_paletes', () => {
      const g = new THREE.Group();
      const madeira = mat('#c49a62', { rough: 0.85 });
      const fresta = mat('#5c4129', { rough: 1 });
      g.add(caixa(0.8, 1.05, 6, madeira, 0, 0.525, 0));
      for (let i = 1; i < 7; i++) g.add(caixa(0.02, 0.03, 6, fresta, -0.41, i * 0.15, 0));
      g.add(caixa(0.95, 0.07, 6.15, mat('#5a3d27', { rough: 0.5 }), 0, 1.09, 0));
      g.add(caixa(0.03, 0.05, 6, mat('#ffd166', { emissive: '#ffb703', emissiveIntensity: 2.5 }), -0.42, 0.98, 0));
      g.add(caixa(0.03, 0.05, 6, mat('#ffd166', { emissive: '#ffb703', emissiveIntensity: 2.5 }), -0.42, 0.08, 0));
      return g;
    });
    balcao.position.set(39.2, y, -15.5);
    this.add(balcao);
    this.fisica.addStaticBox(39.2, y + 0.56, -15.5, 0.45, 0.56, 3.05);
    // prateleira com garrafas e geladeira vermelha atrás do balcão
    for (const yy of [1.4, 1.95]) this.add(caixa(0.3, 0.04, 4.5, mat('#4a2c1d'), ix1 - 0.17, y + yy, -16));
    for (let i = 0; i < 16; i++) {
      const gz = -18 + i * 0.27;
      for (const yy of [1.4, 1.95]) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.3, 8), mat(['#2f7d32', '#7a4a1e', '#c9a227', '#e9ecef'][(i + yy * 10) % 4 | 0], { rough: 0.15 }));
        b.position.set(ix1 - 0.17, y + yy + 0.17, gz);
        this.add(b);
      }
    }
    this.add(caixa(0.8, 2.0, 0.9, mat('#c92a2a', { rough: 0.4 }), ix1 - 0.4, y + 1, -11.3));
    this.add(caixa(0.04, 1.4, 0.7, mat('#bfe3ff', { emissive: '#8fd0ff', emissiveIntensity: 0.9 }), ix1 - 0.82, y + 1.05, -11.3));
    this.fisica.addStaticBox(ix1 - 0.4, y + 1, -11.3, 0.4, 1, 0.45);

    // mesa de sinuca de borda laranja
    const sinuca = this.assets.visual('sinuca_xe', () => {
      const g = new THREE.Group();
      g.add(caixa(2.3, 0.65, 1.2, mat('#3a2418', { rough: 0.6 }), 0, 0.33, 0));
      g.add(caixa(2.6, 0.12, 1.5, mat('#e8590c', { rough: 0.45 }), 0, 0.76, 0));
      g.add(caixa(2.36, 0.04, 1.26, mat('#2b9348', { rough: 0.95 }), 0, 0.83, 0));
      return g;
    });
    sinuca.position.set(31.4, y, -11.4);
    this.add(sinuca);
    this.fisica.addStaticBox(31.4, y + 0.43, -11.4, 1.3, 0.43, 0.75);

    // mesas de madeira com cadeiras dobráveis
    const madeira = mat('#6b4a2e', { rough: 0.75 });
    for (const [mx, mz] of [
      [30.3, -15.3],
      [33.4, -15.6],
      [36.3, -14.2],
    ]) {
      this.add(caixa(0.85, 0.05, 0.85, madeira, mx, y + 0.75, mz));
      this.add(caixa(0.08, 0.75, 0.08, madeira, mx, y + 0.375, mz));
      this.add(caixa(0.5, 0.03, 0.5, madeira, mx, y + 0.02, mz));
      this.fisica.addStaticBox(mx, y + 0.4, mz, 0.43, 0.4, 0.43);
      for (const [dx, dz, rot] of [
        [-0.7, 0, Math.PI / 2],
        [0.7, 0, -Math.PI / 2],
        [0, 0.7, Math.PI],
      ]) {
        const c = this.assets.visual('cadeira_dobravel', () => {
          const g = new THREE.Group();
          g.add(caixa(0.42, 0.04, 0.4, madeira, 0, 0.45, 0));
          g.add(caixa(0.42, 0.35, 0.04, madeira, 0, 0.75, -0.2));
          for (const sx of [-1, 1]) {
            const pe = caixa(0.03, 0.9, 0.03, madeira, sx * 0.19, 0.45, 0);
            pe.rotation.x = 0.35;
            g.add(pe);
            const pe2 = caixa(0.03, 0.5, 0.03, madeira, sx * 0.19, 0.25, 0.1);
            pe2.rotation.x = -0.4;
            g.add(pe2);
          }
          return g;
        });
        c.position.set(mx + dx, y, mz + dz);
        c.rotation.y = rot + Math.PI;
        this.add(c);
      }
    }
    // pilar vermelho com plaquinha de "proibido fumar"
    this.add(caixa(0.45, p.h, 0.45, mat('#c2410c', { rough: 0.6 }), 37.4, y + p.h / 2, -12.6));
    this.fisica.addStaticBox(37.4, y + p.h / 2, -12.6, 0.23, p.h / 2, 0.23);
    const placa = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ map: letreiro('🚭', 'Proibido fumar', { fundo: '#ffffff', cor: '#c92a2a', w: 256, h: 256 }) }));
    placa.position.set(37.4, y + 1.8, -12.36);
    this.add(placa);
    // cartazes de shows (fictícios) na parede da esquerda
    const cartazes: [string, string, string][] = [
      ['FORRÓ DO FAROL', 'sexta • 22h', '#d9480f'],
      ['ROCK NA PRAÇA', 'sábado • 21h', '#5f3dc4'],
      ['SAMBA DO XÊ', 'domingo • 18h', '#2b8a3e'],
      ['KARAOKÊ', 'quarta • 20h', '#c2255c'],
    ];
    cartazes.forEach(([t, sub, cor], i) => {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.98), new THREE.MeshBasicMaterial({ map: cartazShow(t, sub, cor) }));
      c.position.set(ix0 + 0.05, y + 1.9, -18 + i * 1.9);
      c.rotation.y = Math.PI / 2;
      this.add(c);
    });

    // luzes: azul e roxa no palco, e um pendente quente no salão
    const lAzul = new THREE.PointLight('#5c7cfa', 22, 10, 1.4);
    lAzul.position.set(31, y + 3.4, pz1 + 0.3);
    this.add(lAzul);
    const lRoxa = new THREE.PointLight('#da77f2', 18, 10, 1.4);
    lRoxa.position.set(36, y + 3.4, pz1 + 0.3);
    this.add(lRoxa);
    const lSalao = new THREE.PointLight('#ffc078', 24, 11, 1.5);
    lSalao.position.set(33.5, y + 3.3, -12.5);
    this.add(lSalao);
    for (const [lx, lz] of [
      [31.4, -11.4],
      [34.5, -14.5],
    ]) {
      const cupula = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.38, 0.3, 16, 1, true), mat('#222', { rough: 0.5 }));
      (cupula.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
      cupula.position.set(lx, y + 3.2, lz);
      this.add(cupula);
      this.add(caixa(0.18, 0.08, 0.18, mat('#fff2c0', { emissive: '#ffd8a8', emissiveIntensity: 3.5 }), lx, y + 3.1, lz));
      this.add(caixa(0.015, p.h - 3.3, 0.015, mat('#111'), lx, y + 3.3 + (p.h - 3.3) / 2, lz));
    }
  }

  /** Posto Pelox: cobertura com bombas, ilhas, totem de preços, conveniência 24h e um carro abastecendo. */
  private posto(p: Predio): void {
    const y = H;
    const c = POSTO.cobertura;
    // piso de concreto com juntas
    const tPiso = ladrilho('#b9b8b1', '#adaca5', 4);
    tPiso.repeat.set((p.x1 - p.x0) / 3, (p.z1 - p.z0) / 3);
    const piso = new THREE.Mesh(new THREE.PlaneGeometry(p.x1 - p.x0, p.z1 - p.z0), new THREE.MeshStandardMaterial({ map: tPiso, roughness: 0.9 }));
    piso.rotation.x = -Math.PI / 2;
    piso.position.set((p.x0 + p.x1) / 2, y + 0.006, (p.z0 + p.z1) / 2);
    piso.receiveShadow = true;
    this.add(piso);
    // canteiros de grama na frente (com meio-fio amarelo)
    for (const [gx, gw] of [
      [-41.5, 3],
      [-25.8, 3.6],
    ]) {
      this.add(caixa(gw + 0.2, 0.2, 1.6, mat('#ffd43b', { rough: 0.8 }), gx, y + 0.1, 8.8));
      this.add(caixa(gw, 0.22, 1.4, mat('#4c9a3f', { rough: 1 }), gx, y + 0.11, 8.8));
    }

    // cobertura (testeira amarela com faixa vermelha e o nome)
    const cw = c.x1 - c.x0;
    const cd = c.z1 - c.z0;
    const cx = (c.x0 + c.x1) / 2;
    const cz = (c.z0 + c.z1) / 2;
    const amarelo = mat('#ffd43b', { rough: 0.5 });
    const vermelho = mat('#e03131', { rough: 0.5 });
    this.add(caixa(cw, 0.95, cd, mat('#f1f3f5', { rough: 0.6 }), cx, y + c.h, cz));
    this.add(caixa(cw + 0.06, 0.45, cd + 0.06, amarelo, cx, y + c.h + 0.2, cz));
    this.add(caixa(cw + 0.08, 0.22, cd + 0.08, vermelho, cx, y + c.h - 0.2, cz));
    this.fisica.addStaticBox(cx, y + c.h, cz, cw / 2, 0.48, cd / 2);
    const nome = () => new THREE.MeshBasicMaterial({ map: letreiro('PELOX', null, { fundo: '#e03131', cor: '#ffffff', borda: '#ffd43b', w: 512, h: 160 }), toneMapped: false });
    for (const [x, z, rot] of [
      [cx, c.z0 - 0.06, Math.PI],
      [cx, c.z1 + 0.06, 0],
      [c.x0 - 0.06, cz, -Math.PI / 2],
      [c.x1 + 0.06, cz, Math.PI / 2],
    ]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.8), nome());
      m.position.set(x, y + c.h + 0.05, z);
      m.rotation.y = rot;
      this.add(m);
    }
    // luminárias embaixo da cobertura (emissive moderado: o bloom estourava a tela)
    const lumMat = mat('#f8fbff', { emissive: '#e6f2ff', emissiveIntensity: 0.6 });
    for (let i = 0; i < 4; i++)
      for (const lz of [c.z0 + 1.8, c.z1 - 1.8]) {
        const lum = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.5), lumMat);
        lum.rotation.x = Math.PI / 2;
        lum.position.set(c.x0 + 2 + i * 3.4, y + c.h - 0.49, lz);
        this.add(lum);
      }
    for (const lx of [c.x0 + 3.5, c.x1 - 3.5]) {
      const l = new THREE.PointLight('#eef6ff', 6, 10, 1.6);
      l.position.set(lx, y + c.h - 0.8, cz);
      this.add(l);
    }

    // ilhas com pilares e bombas
    for (const il of POSTO.ilhas) {
      this.add(caixa(1.3, 0.22, 4.8, mat('#d9d6cf', { rough: 0.9 }), il.x, y + 0.11, il.z));
      this.add(caixa(1.34, 0.08, 4.84, mat('#ffd43b'), il.x, y + 0.2, il.z));
      this.fisica.addStaticBox(il.x, y + 0.11, il.z, 0.65, 0.11, 2.4);
      // pilares até a cobertura (branco, faixa vermelha e amarela)
      for (const pz of [il.z - 2.1, il.z + 2.1]) {
        this.add(caixa(0.45, c.h - 0.2, 0.45, mat('#f8f9fa', { rough: 0.6 }), il.x, y + 0.2 + (c.h - 0.6) / 2, pz));
        this.add(caixa(0.47, 0.5, 0.47, vermelho, il.x, y + 1.0, pz));
        this.add(caixa(0.47, 0.25, 0.47, amarelo, il.x, y + 1.38, pz));
        this.fisica.addStaticBox(il.x, y + c.h / 2, pz, 0.23, c.h / 2, 0.23);
      }
      // duas bombas
      for (const bz of [il.z - 0.9, il.z + 0.9]) {
        const b = this.assets.visual('bomba_combustivel', () => {
          const g = new THREE.Group();
          g.add(caixa(0.75, 1.75, 0.55, mat('#f8f9fa', { rough: 0.5 }), 0, 0.875, 0));
          g.add(caixa(0.77, 0.3, 0.57, vermelho, 0, 1.6, 0));
          g.add(caixa(0.77, 0.12, 0.57, amarelo, 0, 1.4, 0));
          for (const s of [-1, 1]) {
            g.add(caixa(0.02, 0.3, 0.4, mat('#69db7c', { emissive: '#40c057', emissiveIntensity: 1.6 }), s * 0.39, 1.15, 0));
            // mangueira e bico
            const mang = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 6, 16, Math.PI), mat('#111', { rough: 0.8 }));
            mang.position.set(s * 0.4, 0.95, 0.12);
            mang.rotation.y = Math.PI / 2;
            mang.rotation.z = Math.PI / 2;
            g.add(mang);
            g.add(caixa(0.06, 0.18, 0.1, mat('#e03131'), s * 0.42, 0.7, 0.3));
          }
          return g;
        });
        b.position.set(il.x, y + 0.22, bz);
        this.add(b);
      }
    }
    // carro popular abastecendo
    const carro = carroPopular('#c92a2a');
    carro.position.set(-33.6, y, 12.7);
    carro.rotation.y = Math.PI;
    this.add(carro);
    this.fisica.addStaticBox(-33.6, y + 0.75, 12.7, 0.85, 0.75, 1.9);

    // totem de preços na esquina
    const { x: tx, z: tz } = POSTO.totem;
    this.add(caixa(0.3, 1.4, 0.3, mat('#adb5bd', { metal: 0.6 }), tx, y + 0.7, tz));
    const painel = new THREE.MeshBasicMaterial({ map: totemPrecos(), toneMapped: false });
    const lateral = mat('#e03131');
    const totem = new THREE.Mesh(new THREE.BoxGeometry(1.25, 3.75, 0.35), [lateral, lateral, lateral, lateral, painel, painel]);
    totem.position.set(tx, y + 1.4 + 1.875, tz);
    totem.rotation.y = 0.35;
    totem.castShadow = true;
    this.add(totem);
    this.fisica.addStaticBox(tx, y + 2.6, tz, 0.4, 2.6, 0.4, 0.35);

    // conveniência 24h (maciça) com vitrine iluminada e janelinha do caixa
    const cv = POSTO.conveniencia;
    const vw = cv.x1 - cv.x0;
    const vd = cv.z1 - cv.z0;
    const vx = (cv.x0 + cv.x1) / 2;
    const vz = (cv.z0 + cv.z1) / 2;
    this.add(caixa(vw, cv.h, vd, mat('#f8f9fa', { rough: 0.7 }), vx, y + cv.h / 2, vz));
    this.fisica.addStaticBox(vx, y + cv.h / 2, vz, vw / 2, cv.h / 2, vd / 2);
    this.add(caixa(vw + 0.1, 0.5, vd + 0.1, amarelo, vx, y + cv.h - 0.05, vz));
    this.add(caixa(vw + 0.12, 0.2, vd + 0.12, vermelho, vx, y + cv.h - 0.4, vz));
    // vitrine
    this.add(caixa(vw - 3.2, 2.1, 0.06, mat('#e7f5ff', { emissive: '#d0ebff', emissiveIntensity: 0.5, rough: 0.1 }), vx - 1.2, y + 1.35, cv.z0 - 0.03));
    for (let i = 0; i <= 6; i++) this.add(caixa(0.06, 2.1, 0.08, mat('#495057', { metal: 0.6 }), cv.x0 + 0.4 + (i * (vw - 3.2)) / 6, y + 1.35, cv.z0 - 0.05));
    // prateleiras vistas pela vitrine
    for (const yy of [0.7, 1.2, 1.7]) this.add(caixa(vw - 3.6, 0.06, 0.05, mat('#f59f00', { emissive: '#f08c00', emissiveIntensity: 0.6 }), vx - 1.2, y + yy, cv.z0 + 0.02));
    // porta de vidro
    this.add(caixa(1.4, 2.3, 0.06, mat('#a5d8ff', { emissive: '#74c0fc', emissiveIntensity: 0.7, rough: 0.05 }), cv.x1 - 1.4, y + 1.15, cv.z0 - 0.03));
    const letreiroConv = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 0.75),
      new THREE.MeshBasicMaterial({ map: letreiro('CONVENIÊNCIA PELOX 24H', null, { fundo: '#e03131', cor: '#ffffff', borda: '#ffd43b', w: 1024, h: 128 }), toneMapped: false }),
    );
    letreiroConv.position.set(vx, y + 3.15, cv.z0 - 0.07);
    letreiroConv.rotation.y = Math.PI;
    this.add(letreiroConv);
    // janelinha do caixa com balcão
    this.add(caixa(2.0, 0.12, 0.6, mat('#e03131'), -36.8, y + 1.05, cv.z0 - 0.3));
    this.add(caixa(2.0, 1.05, 0.1, mat('#ced4da'), -36.8, y + 0.52, cv.z0 - 0.55));
    this.fisica.addStaticBox(-36.8, y + 0.55, cv.z0 - 0.33, 1.0, 0.55, 0.32);
    const caixaTxt = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.32), new THREE.MeshBasicMaterial({ map: letreiro('CAIXA', null, { fundo: '#ffd43b', cor: '#c92a2a', w: 320, h: 100 }), toneMapped: false }));
    caixaTxt.position.set(-36.8, y + 2.5, cv.z0 - 0.07);
    caixaTxt.rotation.y = Math.PI;
    this.add(caixaTxt);
    const lc = new THREE.PointLight('#fff4e0', 16, 8, 1.5);
    lc.position.set(-36.8, y + 2.6, cv.z0 - 1.2);
    this.add(lc);
    // calibrador de pneu
    this.add(caixa(0.3, 1.3, 0.3, mat('#1c7ed6'), -27, y + 0.65, 20));
    this.add(caixa(0.32, 0.3, 0.32, mat('#ffd43b'), -27, y + 1.2, 20));
    this.fisica.addStaticBox(-27, y + 0.65, 20, 0.15, 0.65, 0.15);
  }

  /** Prédios altos de apartamento (a cara da Farolândia), fora do bairro jogável. */
  private torres(): void {
    const lista: [number, number, number, number, number, string, string | null][] = [
      [20, 44, 14, 11, 40, '#f1f3f5', '#2f9e44'],
      [38, 42, 12, 11, 34, '#e9ecef', '#2b8a3e'],
      [-4, 47, 12, 12, 28, '#dee2e6', '#1c7ed6'],
      [-28, 44, 13, 11, 36, '#f8f9fa', '#495057'],
      [24, -45, 14, 12, 44, '#f8f9fa', '#2f9e44'],
      [44, -42, 12, 11, 31, '#d0ebff', '#1971c2'],
      [-30, -46, 14, 12, 38, '#f1f3f5', null],
      [64, 8, 12, 14, 38, '#e9ecef', '#2b8a3e'],
      [-64, -6, 12, 14, 30, '#dee2e6', null],
    ];
    lista.forEach(([x, z, w, d, h, cor, faixa], i) => {
      const t = torreApartamentos(w, d, h, cor, faixa, 101 + i * 37);
      t.position.set(x, 0, z);
      t.rotation.y = (this.r() - 0.5) * 0.2;
      this.add(t);
    });
  }

  private pontoDeOnibus(): void {
    const { x, z } = PONTO_ONIBUS;
    const p = this.assets.visual('ponto_onibus', () => {
      const g = new THREE.Group();
      const metal = mat('#5c677d', { metal: 0.6, rough: 0.4 });
      g.add(caixa(3.2, 0.1, 1.4, metal, 0, 2.5, 0));
      g.add(caixa(3.2, 1.8, 0.05, mat('#a5d8ff', { rough: 0.05, metal: 0.2 }), 0, 1.5, 0.65));
      for (const s of [-1, 1]) g.add(caixa(0.08, 2.5, 0.08, metal, s * 1.55, 1.25, 0.6));
      g.add(caixa(2.6, 0.08, 0.4, metal, 0, 0.5, 0.4));
      const placa = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.5), new THREE.MeshBasicMaterial({ map: letreiro('PONTO', 'Linha 007 • Centro / Praia', { fundo: '#1864ab', cor: '#ffffff', w: 512, h: 180 }), toneMapped: false }));
      placa.position.set(1.1, 2.85, 0);
      g.add(placa);
      return g;
    });
    p.position.set(x, H, z);
    p.rotation.y = Math.PI;
    this.add(p);
    this.fisica.addStaticBox(x, H + 1.0, z - 0.65, 1.6, 1.0, 0.05);
    this.fisica.addStaticBox(x, H + 0.27, z - 0.4, 1.3, 0.27, 0.2);
  }

  // ───────────────────────────── postes e fios ─────────────────────────────
  private postes(): void {
    const n = POSTES.length;
    const mPoste = mat('#7d7f86', { rough: 0.7 });
    const poste = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.14, ALTURA_POSTE, 8), mPoste, n);
    const braco = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.08, 1.4), mPoste, n);
    const lampada = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, 0.12, 0.6), mat('#fff0cc', { emissive: '#ffc061', emissiveIntensity: 3.5 }), n);
    const poca = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(9, 9),
      new THREE.MeshBasicMaterial({ map: pocaDeLuz(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 }),
      n,
    );
    poste.castShadow = true;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const um = new THREE.Vector3(1, 1, 1);
    const topos: THREE.Vector3[] = [];
    POSTES.forEach((p, i) => {
      // o braço aponta para a rua
      const naAvenida = Math.abs(p.z) < 8;
      const dirX = naAvenida ? 0 : -Math.sign(p.x);
      const dirZ = naAvenida ? -Math.sign(p.z) : 0;
      const rot = Math.atan2(dirX, dirZ);
      m4.makeTranslation(p.x, H + ALTURA_POSTE / 2, p.z);
      poste.setMatrixAt(i, m4);
      q.setFromEuler(e.set(0, rot, 0));
      m4.compose(new THREE.Vector3(p.x + dirX * 0.7, H + ALTURA_POSTE - 0.15, p.z + dirZ * 0.7), q, um);
      braco.setMatrixAt(i, m4);
      const lp = new THREE.Vector3(p.x + dirX * 1.35, H + ALTURA_POSTE - 0.28, p.z + dirZ * 1.35);
      m4.compose(lp, q, um);
      lampada.setMatrixAt(i, m4);
      this.postesPos.push(lp);
      q.setFromEuler(e.set(-Math.PI / 2, 0, 0));
      m4.compose(new THREE.Vector3(lp.x, 0.02 + (Math.abs(lp.z) < 4 || Math.abs(lp.x) < 4 ? 0 : H), lp.z), q, um);
      poca.setMatrixAt(i, m4);
      topos.push(new THREE.Vector3(p.x, H + ALTURA_POSTE - 0.4, p.z));
    });
    this.add(poste);
    this.add(braco);
    this.add(lampada);
    this.add(poca);

    // Fios: cada poste ligado ao próximo da mesma rua (e uns fios extras bagunçados)
    const pts: number[] = [];
    const fio = (a: THREE.Vector3, b: THREE.Vector3, sag: number, dy = 0) => {
      const seg = 10;
      for (let i = 0; i < seg; i++) {
        const u0 = i / seg;
        const u1 = (i + 1) / seg;
        const p0 = a.clone().lerp(b, u0);
        const p1 = a.clone().lerp(b, u1);
        p0.y += dy - Math.sin(u0 * Math.PI) * sag;
        p1.y += dy - Math.sin(u1 * Math.PI) * sag;
        pts.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
      }
    };
    for (let i = 0; i < 7; i++) {
      fio(topos[i], topos[i + 1], 0.9);
      fio(topos[i], topos[i + 1], 1.2, -0.25);
    }
    for (let i = 8; i < 11; i++) if (i !== 9) fio(topos[i], topos[i + 1], 0.9);
    // fios até as casas
    for (const pr of PREDIOS.filter((p) => p.tipo === 'casa' && (p.frente === 'S' || p.frente === 'N'))) {
      const f = fachada(pr);
      const alvo = new THREE.Vector3(f.cx, H + pr.h - 0.3, f.cz);
      let melhor = topos[0];
      for (const t of topos) if (t.distanceTo(alvo) < melhor.distanceTo(alvo)) melhor = t;
      fio(melhor, alvo, 0.5);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#141018' })));
    for (const t of topos) this.fisica.addStaticCylinder(t.x, H + ALTURA_POSTE / 2, t.z, ALTURA_POSTE / 2, 0.13, true);
  }

  /** Silhueta da cidade ao fundo (prédios escuros com janelas acesas). */
  private horizonte(): void {
    const n = 70;
    const caixas = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#241a3a', roughness: 1 }), n);
    const janelas = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.9, 1.1), new THREE.MeshBasicMaterial({ color: '#ffc875', toneMapped: false, fog: false }), n * 5);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    let j = 0;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const raio = 85 + this.r() * 30;
      const w = 8 + this.r() * 12;
      const h = 6 + this.r() * 22;
      const x = Math.cos(a) * raio * 1.2;
      const z = Math.sin(a) * raio * 0.8;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + Math.PI / 2);
      m4.compose(new THREE.Vector3(x, h / 2, z), q, new THREE.Vector3(w, h, w));
      caixas.setMatrixAt(i, m4);
      for (let k = 0; k < 5; k++) {
        if (this.r() < 0.4) continue;
        const dir = new THREE.Vector3(-x, 0, -z).normalize();
        const lado = new THREE.Vector3(-dir.z, 0, dir.x);
        const p = new THREE.Vector3(x, 2 + this.r() * (h - 3), z)
          .addScaledVector(dir, w / 2 + 0.05)
          .addScaledVector(lado, (this.r() - 0.5) * (w - 2));
        const qq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
        m4.compose(p, qq, new THREE.Vector3(1, 1, 1));
        janelas.setMatrixAt(j++, m4);
      }
    }
    janelas.count = j;
    this.add(caixas);
    this.add(janelas);
  }

  /** Luzes dinâmicas vão para os postes mais próximos do jogador (o resto é emissive + poça). */
  update(dt: number, foco: THREE.Vector3, t: number): void {
    this.tempoLuz -= dt;
    if (this.tempoLuz <= 0) {
      this.tempoLuz = 0.3;
      this.distribuirLuzes(foco);
    }
    this.animarLuzes(dt);
    // fumaça do churrasquinho
    for (const f of this.fumaca) {
      f.t = (f.t + dt * 0.35) % 1;
      f.s.position.set(CHURRASQUINHO.x + Math.sin(f.t * 6 + f.s.id) * 0.25, H + 1.2 + f.t * 3, CHURRASQUINHO.z + f.t * 0.6);
      f.s.scale.setScalar(0.4 + f.t * 1.6);
      (f.s.material as THREE.SpriteMaterial).opacity = 0.45 * (1 - f.t);
    }
    if (this.facho) this.facho.rotation.y = t * 0.9;
    for (const p of this.pas) p.rotation.y += dt * 7;
    if (this.brasas) (this.brasas.material as THREE.MeshStandardMaterial).emissiveIntensity = 2.5 + Math.sin(t * 7) * 0.6 + Math.sin(t * 13) * 0.3;
  }
}
