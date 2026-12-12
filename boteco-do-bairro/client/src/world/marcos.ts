import * as THREE from 'three';
import { caixa, mat } from '../assets/AssetRegistry';
import { muroPichado } from '../render/textures';

/**
 * Marcos da Farolândia feitos em código: o farol da praça, o logo do Xê Music Bar
 * e os prédios altos de apartamento em volta do bairro.
 */

const CIMA = new THREE.Vector3(0, 1, 0);

/** Barra (cilindro) ligando dois pontos. */
function barra(a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material): THREE.Mesh {
  const d = b.clone().sub(a);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), m);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(CIMA, d.normalize());
  mesh.castShadow = true;
  return mesh;
}

/**
 * Treliça de `n` pernas indo do raio r0 (altura y0) ao raio r1 (altura y1),
 * com anéis horizontais e diagonais em X entre pernas vizinhas.
 */
function trelica(g: THREE.Group, n: number, r0: number, y0: number, r1: number, y1: number, niveis: number, rb: number, m: THREE.Material, giro = 0): void {
  const ponto = (i: number, u: number) => {
    const a = (i / n) * Math.PI * 2 + giro;
    const r = THREE.MathUtils.lerp(r0, r1, u);
    return new THREE.Vector3(Math.cos(a) * r, THREE.MathUtils.lerp(y0, y1, u), Math.sin(a) * r);
  };
  for (let i = 0; i < n; i++) {
    g.add(barra(ponto(i, 0), ponto(i, 1), rb * 1.6, m));
    for (let k = 0; k < niveis; k++) {
      const u0 = k / niveis;
      const u1 = (k + 1) / niveis;
      const j = (i + 1) % n;
      g.add(barra(ponto(i, u1), ponto(j, u1), rb, m));
      g.add(barra(ponto(i, u0), ponto(j, u1), rb * 0.8, m));
      g.add(barra(ponto(j, u0), ponto(i, u1), rb * 0.8, m));
    }
  }
}

/** Guarda-corpo circular: postes e dois corrimãos. */
function guardaCorpo(g: THREE.Group, r: number, y: number, h: number, postes: number, m: THREE.Material): void {
  for (let i = 0; i < postes; i++) {
    const a = (i / postes) * Math.PI * 2;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, h, 5), m);
    p.position.set(Math.cos(a) * r, y + h / 2, Math.sin(a) * r);
    g.add(p);
  }
  for (const yy of [y + h, y + h * 0.5]) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.03, 5, 48), m);
    t.rotation.x = Math.PI / 2;
    t.position.y = yy;
    g.add(t);
  }
}

/** Altura do centro da lanterna (para o facho). */
export const ALTURA_LANTERNA = 24.35;

/**
 * Farol de ferro da praça (pivô no chão, no centro): pernas pretas abertas até o disco da plataforma,
 * cone branco pichado com treliça por fora, torre treliçada com tubo branco no meio,
 * galeria lá em cima e a lanterna com cúpula.
 */
export function criarFarol(): THREE.Group {
  const g = new THREE.Group();
  const ferro = mat('#1f2733', { metal: 0.6, rough: 0.5 });
  const ferroClaro = mat('#38404d', { metal: 0.5, rough: 0.5 });
  const branco = mat('#eef0ea', { rough: 0.7 });

  // sapatas de concreto das pernas
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.add(caixa(0.55, 0.25, 0.55, mat('#9a9286', { rough: 1 }), Math.cos(a) * 4.2, 0.12, Math.sin(a) * 4.2));
  }
  // 1º lance: 8 pernas abrindo até o chão
  trelica(g, 8, 4.2, 0.2, 2.75, 5.1, 2, 0.05, ferro);
  // coluna do meio e raios por baixo do disco
  g.add(barra(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 5.1, 0), 0.22, ferro));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.add(barra(new THREE.Vector3(Math.cos(a) * 2.75, 5.1, Math.sin(a) * 2.75), new THREE.Vector3(0, 3.6, 0), 0.05, ferro));
    g.add(barra(new THREE.Vector3(Math.cos(a) * 3.6, 5.1, Math.sin(a) * 3.6), new THREE.Vector3(0, 5.1, 0), 0.06, ferro));
  }
  // disco da plataforma
  const disco = new THREE.Mesh(new THREE.CylinderGeometry(3.75, 3.6, 0.32, 40), [mat('#2a303a', { rough: 0.7 }), mat('#d8d6cf', { rough: 0.8 }), mat('#2a303a', { rough: 0.7 })]);
  disco.position.y = 5.26;
  disco.castShadow = disco.receiveShadow = true;
  g.add(disco);
  guardaCorpo(g, 3.6, 5.42, 1.0, 32, mat('#cfd4da', { metal: 0.6, rough: 0.4 }));

  // corpo branco em cone, pichado e com ferrugem
  const tPicho = muroPichado(1987, '#eceee8');
  tPicho.wrapS = THREE.RepeatWrapping;
  tPicho.repeat.set(2, 1);
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 2.25, 6.6, 28), [new THREE.MeshStandardMaterial({ map: tPicho, roughness: 0.85 }), branco, branco]);
  cone.position.y = 5.42 + 3.3;
  cone.castShadow = true;
  g.add(cone);
  trelica(g, 8, 2.42, 5.42, 1.62, 12.05, 3, 0.04, ferro, Math.PI / 8);
  // galeria do meio
  const gal = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.05, 0.14, 32), ferroClaro);
  gal.position.y = 12.1;
  g.add(gal);
  guardaCorpo(g, 2.0, 12.17, 0.85, 20, mat('#e9ecef', { metal: 0.4, rough: 0.5 }));

  // torre de cima: treliça preta com tubo branco no meio
  trelica(g, 6, 1.6, 12.17, 0.62, 22.45, 5, 0.045, ferro);
  const tubo = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.46, 10.3, 16), branco);
  tubo.position.y = 17.3;
  tubo.castShadow = true;
  g.add(tubo);

  // galeria de cima, casa da lanterna e cúpula
  const gal2 = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.14, 24), ferroClaro);
  gal2.position.y = 22.52;
  g.add(gal2);
  guardaCorpo(g, 1.1, 22.59, 0.75, 14, mat('#e9ecef', { metal: 0.4, rough: 0.5 }));
  const casa = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.8, 1.25, 20), branco);
  casa.position.y = 23.2;
  g.add(casa);
  const janelas = new THREE.Mesh(new THREE.CylinderGeometry(0.805, 0.805, 0.28, 20, 1, true), mat('#24303f', { rough: 0.3 }));
  janelas.position.y = 23.3;
  g.add(janelas);
  const gal3 = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.08, 20), branco);
  gal3.position.y = 23.86;
  g.add(gal3);
  const vidro = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.85, 16), mat('#fff3c4', { emissive: '#ffe08a', emissiveIntensity: 3.2 }));
  vidro.position.y = ALTURA_LANTERNA;
  g.add(vidro);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.add(caixa(0.05, 0.85, 0.05, ferro, Math.cos(a) * 0.6, ALTURA_LANTERNA, Math.sin(a) * 0.6));
  }
  const cupula = new THREE.Mesh(new THREE.SphereGeometry(0.66, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), branco);
  cupula.position.y = 24.78;
  g.add(cupula);
  g.add(barra(new THREE.Vector3(0, 25.4, 0), new THREE.Vector3(0, 25.9, 0), 0.03, ferro));
  return g;
}

/** Dois fachos de luz girando (cones aditivos, baratos). Pivô na lanterna. */
export function criarFacho(): THREE.Group {
  const g = new THREE.Group();
  const comp = 34;
  const geo = new THREE.ConeGeometry(2.6, comp, 20, 1, true);
  geo.rotateZ(Math.PI / 2);
  geo.translate(comp / 2, 0, 0);
  const m = new THREE.MeshBasicMaterial({ color: '#fff1b8', transparent: true, opacity: 0.055, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (const r of [0, Math.PI]) {
    const c = new THREE.Mesh(geo, m);
    c.rotation.y = r;
    c.rotation.z = -0.05;
    g.add(c);
  }
  return g;
}

/** Logo redondo do Xê Music Bar (fictício: estrela e letras, sem rosto de ninguém). */
export function logoXe(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 512, 512);
  g.fillStyle = '#1f5f6b';
  g.beginPath();
  g.arc(256, 256, 250, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#c92a2a';
  g.beginPath();
  g.arc(256, 256, 214, 0, Math.PI * 2);
  g.fill();
  // estrela
  g.fillStyle = '#ffd43b';
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 26 : 62;
    g.lineTo(256 + Math.cos(a) * r, 128 + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#ffffff';
  g.strokeStyle = '#111111';
  g.lineWidth = 12;
  g.font = '900 170px "Baloo 2", system-ui, sans-serif';
  g.strokeText('XÊ', 256, 285);
  g.fillText('XÊ', 256, 285);
  g.font = '800 50px "Baloo 2", system-ui, sans-serif';
  g.lineWidth = 6;
  g.strokeText('MUSIC BAR', 256, 405);
  g.fillText('MUSIC BAR', 256, 405);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Cartaz de show (fictício) para as paredes do Xê. */
export function cartazShow(titulo: string, sub: string, fundo: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 360;
  const g = c.getContext('2d')!;
  g.fillStyle = fundo;
  g.fillRect(0, 0, 256, 360);
  g.fillStyle = 'rgba(255,255,255,0.15)';
  for (let i = 0; i < 6; i++) g.fillRect(0, 40 + i * 52, 256, 18);
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.font = '900 40px "Baloo 2", system-ui, sans-serif';
  titulo.split(' ').forEach((p, i) => g.fillText(p, 128, 120 + i * 44));
  g.font = '700 24px "Baloo 2", system-ui, sans-serif';
  g.fillText(sub, 128, 320);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Canvas de fachada de prédio: janelas por andar (cor) e só as acesas (brilho). */
function janelasPredio(colunas: number, andares: number, parede: string, faixa: string | null, seed: number): { cor: THREE.CanvasTexture; brilho: THREE.CanvasTexture } {
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const W = colunas * 24;
  const H = andares * 20;
  const [a, b] = [document.createElement('canvas'), document.createElement('canvas')];
  a.width = b.width = W;
  a.height = b.height = H;
  const ga = a.getContext('2d')!;
  const gb = b.getContext('2d')!;
  ga.fillStyle = parede;
  ga.fillRect(0, 0, W, H);
  gb.fillStyle = '#000';
  gb.fillRect(0, 0, W, H);
  if (faixa) {
    ga.fillStyle = faixa;
    ga.fillRect(0, 0, 10, H);
    ga.fillRect(W - 10, 0, 10, H);
  }
  for (let y = 0; y < andares; y++)
    for (let x = 0; x < colunas; x++) {
      const acesa = r() < 0.3;
      const cor = acesa ? (r() < 0.7 ? '#ffd38a' : '#cfe8ff') : '#3a4256';
      ga.fillStyle = cor;
      ga.fillRect(x * 24 + 5, y * 20 + 4, 14, 11);
      // sacadinha
      ga.fillStyle = 'rgba(255,255,255,0.35)';
      ga.fillRect(x * 24 + 3, y * 20 + 15, 18, 2);
      if (acesa) {
        gb.fillStyle = cor;
        gb.fillRect(x * 24 + 5, y * 20 + 4, 14, 11);
      }
    }
  const cor = new THREE.CanvasTexture(a);
  cor.colorSpace = THREE.SRGBColorSpace;
  const brilho = new THREE.CanvasTexture(b);
  brilho.colorSpace = THREE.SRGBColorSpace;
  return { cor, brilho };
}

/** Prédio alto de apartamento (pivô no chão, no centro). Só cenário: ninguém chega lá. */
export function torreApartamentos(w: number, d: number, h: number, parede: string, faixa: string | null, seed: number): THREE.Group {
  const g = new THREE.Group();
  const andares = Math.round(h / 2.9);
  const face = (larg: number, sd: number) => {
    const t = janelasPredio(Math.max(3, Math.round(larg / 2.6)), andares, parede, faixa, sd);
    return new THREE.MeshStandardMaterial({ map: t.cor, emissiveMap: t.brilho, emissive: '#ffffff', emissiveIntensity: 0.9, roughness: 0.85 });
  };
  const mw = face(w, seed);
  const md = face(d, seed + 7);
  const topo = mat(parede, { rough: 0.9 });
  const corpo = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [md, md, topo, topo, mw, mw]);
  corpo.position.y = h / 2;
  g.add(corpo);
  // casa de máquinas e caixa d'água no topo
  g.add(caixa(w * 0.35, 2.2, d * 0.35, topo, 0, h + 1.1, 0));
  // luz vermelha de balizamento
  g.add(caixa(0.3, 0.3, 0.3, mat('#ff4d4d', { emissive: '#ff2020', emissiveIntensity: 3 }), 0, h + 2.4, 0));
  return g;
}
