import * as THREE from 'three';
import { caixa, mat } from '../assets/AssetRegistry';

/**
 * Coisas de boteco brasileiro feitas em código (texturas em canvas e malhas simples):
 * azulejo português, bandeirinhas de São João, bandeira, flâmulas de time fictício,
 * quadro-negro do cardápio, filtro de barro, estufa de salgados, ventilador de teto,
 * totem de preço do posto e um carro popular.
 */

const FONTE = '"Baloo 2", system-ui, sans-serif';

function tela(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function textura(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Azulejo português azul e branco (um ladrilho; repita com `repeat`). */
export function azulejo(): THREE.CanvasTexture {
  const [c, g] = tela(128, 128);
  g.fillStyle = '#f4f6fb';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#1f4e9c';
  g.fillStyle = '#1f4e9c';
  g.lineWidth = 6;
  // flor central
  g.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    g.moveTo(64, 64);
    g.quadraticCurveTo(64 + Math.cos(a + 0.6) * 46, 64 + Math.sin(a + 0.6) * 46, 64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40);
    g.quadraticCurveTo(64 + Math.cos(a - 0.6) * 46, 64 + Math.sin(a - 0.6) * 46, 64, 64);
  }
  g.stroke();
  g.beginPath();
  g.arc(64, 64, 9, 0, Math.PI * 2);
  g.fill();
  // quartos de círculo nos cantos (formam o desenho quando repete)
  g.lineWidth = 5;
  for (const [x, y] of [
    [0, 0],
    [128, 0],
    [0, 128],
    [128, 128],
  ]) {
    g.beginPath();
    g.arc(x, y, 30, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(x, y, 14, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = 'rgba(30,60,120,0.25)';
  g.lineWidth = 2;
  g.strokeRect(1, 1, 126, 126);
  const t = textura(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Bandeira do Brasil (desenho simplificado). */
export function bandeiraBrasil(): THREE.CanvasTexture {
  const [c, g] = tela(420, 294);
  g.fillStyle = '#009c3b';
  g.fillRect(0, 0, 420, 294);
  g.fillStyle = '#ffdf00';
  g.beginPath();
  g.moveTo(210, 24);
  g.lineTo(396, 147);
  g.lineTo(210, 270);
  g.lineTo(24, 147);
  g.closePath();
  g.fill();
  g.fillStyle = '#002776';
  g.beginPath();
  g.arc(210, 147, 72, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#ffffff';
  g.lineWidth = 12;
  g.beginPath();
  g.arc(210, 260, 150, Math.PI * 1.32, Math.PI * 1.68);
  g.stroke();
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 18; i++) {
    const a = i * 2.39;
    const r = 18 + (i % 5) * 9;
    g.fillRect(210 + Math.cos(a) * r, 160 + Math.sin(a) * r * 0.6, 3, 3);
  }
  return textura(c);
}

/** Flâmula triangular de time (fictício). */
export function flamula(nome: string, fundo: string, cor: string): THREE.CanvasTexture {
  const [c, g] = tela(256, 384);
  g.clearRect(0, 0, 256, 384);
  g.fillStyle = fundo;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(256, 0);
  g.lineTo(128, 384);
  g.closePath();
  g.fill();
  g.fillStyle = cor;
  g.fillRect(0, 0, 256, 30);
  g.textAlign = 'center';
  g.font = `900 52px ${FONTE}`;
  nome.split(' ').forEach((p, i) => g.fillText(p, 128, 110 + i * 56));
  g.font = `900 70px ${FONTE}`;
  g.fillText('★', 128, 260);
  return textura(c);
}

/** Quadro-negro com giz (cardápio, avisos). */
export function quadroNegro(titulo: string, linhas: string[]): THREE.CanvasTexture {
  const [c, g] = tela(512, 360);
  g.fillStyle = '#7a4a24';
  g.fillRect(0, 0, 512, 360);
  g.fillStyle = '#23302a';
  g.fillRect(14, 14, 484, 332);
  g.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 30; i++) g.fillRect(Math.random() * 480 + 16, Math.random() * 320 + 16, 60, 3);
  g.textAlign = 'center';
  g.fillStyle = '#ffe066';
  g.font = `800 46px ${FONTE}`;
  g.fillText(titulo, 256, 66);
  g.fillStyle = '#f8f9fa';
  g.font = `600 32px ${FONTE}`;
  linhas.forEach((l, i) => g.fillText(l, 256, 116 + i * 44));
  return textura(c);
}

/** Painel do totem do posto: logo e preços em LED (fictícios). */
export function totemPrecos(): THREE.CanvasTexture {
  const [c, g] = tela(256, 768);
  g.fillStyle = '#ffd43b';
  g.fillRect(0, 0, 256, 768);
  g.fillStyle = '#e03131';
  g.fillRect(14, 14, 228, 200);
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.font = `italic 900 72px ${FONTE}`;
  g.fillText('PELOX', 128, 130);
  g.font = `700 24px ${FONTE}`;
  g.fillText('combustíveis', 128, 178);
  const precos: [string, string][] = [
    ['GASOLINA', '6,29'],
    ['ETANOL', '4,19'],
    ['DIESEL', '6,09'],
  ];
  precos.forEach(([n, v], i) => {
    const y = 250 + i * 160;
    g.fillStyle = '#212529';
    g.fillRect(14, y, 228, 140);
    g.fillStyle = '#ffffff';
    g.font = `800 28px ${FONTE}`;
    g.fillText(n, 128, y + 38);
    g.fillStyle = '#ff6b6b';
    g.font = `900 64px monospace`;
    g.fillText(v, 128, y + 112);
  });
  return textura(c);
}

/**
 * Cordão de bandeirinhas de São João entre dois pontos (barriga no meio).
 * Instanciado: muitas bandeirinhas por quase nada.
 */
export function bandeirinhas(a: THREE.Vector3, b: THREE.Vector3, barriga = 0.35, espaco = 0.32): THREE.Object3D {
  const g = new THREE.Group();
  const n = Math.max(2, Math.floor(a.distanceTo(b) / espaco));
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.11, 0, 0, 0.11, 0, 0, 0, -0.26, 0], 3));
  tri.computeVertexNormals();
  const inst = new THREE.InstancedMesh(tri, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), n);
  const cores = ['#e03131', '#f59f00', '#2f9e44', '#1c7ed6', '#ae3ec9', '#ffd43b', '#f06595'];
  const dir = b.clone().sub(a);
  const giro = Math.atan2(-dir.z, dir.x);
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), giro);
  const m4 = new THREE.Matrix4();
  const pts: number[] = [];
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    const p = a.clone().lerp(b, u);
    p.y -= Math.sin(u * Math.PI) * barriga;
    m4.compose(p, q, new THREE.Vector3(1, 1, 1));
    inst.setMatrixAt(i, m4);
    inst.setColorAt(i, new THREE.Color(cores[i % cores.length]));
  }
  for (let i = 0; i <= 16; i++) {
    const u = i / 16;
    const p = a.clone().lerp(b, u);
    p.y -= Math.sin(u * Math.PI) * barriga;
    pts.push(p.x, p.y, p.z);
  }
  const linha = new THREE.BufferGeometry();
  linha.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.add(new THREE.Line(linha, new THREE.LineBasicMaterial({ color: '#3b2f2f' })));
  g.add(inst);
  return g;
}

/** Filtro de barro (duas talhas de terracota e a torneirinha). */
export function filtroDeBarro(): THREE.Group {
  const g = new THREE.Group();
  const barro = mat('#b5542f', { rough: 0.95 });
  const baixo = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.34, 16), barro);
  baixo.position.y = 0.17;
  const cima = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.2, 0.3, 16), barro);
  cima.position.y = 0.49;
  const tampa = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), barro);
  tampa.position.y = 0.64;
  g.add(baixo, cima, tampa);
  g.add(caixa(0.04, 0.04, 0.1, mat('#c9ced6', { metal: 0.9, rough: 0.3 }), 0, 0.1, 0.2));
  g.add(caixa(0.4, 0.02, 0.02, mat('#e9d8a6'), 0, 0.34, 0.19)); // faixinha pintada
  return g;
}

/** Estufa de salgados no balcão: coxinhas e pastéis sob o vidro, com luz. */
export function estufaSalgados(): THREE.Group {
  const g = new THREE.Group();
  g.add(caixa(0.8, 0.06, 0.45, mat('#c9ced6', { metal: 0.7, rough: 0.35 }), 0, 0.03, 0));
  const vidro = new THREE.MeshStandardMaterial({ color: '#dff3ff', transparent: true, opacity: 0.25, roughness: 0.05 });
  g.add(caixa(0.8, 0.42, 0.45, vidro, 0, 0.27, 0));
  g.add(caixa(0.82, 0.04, 0.47, mat('#c9ced6', { metal: 0.7, rough: 0.35 }), 0, 0.5, 0));
  g.add(caixa(0.6, 0.02, 0.05, mat('#fff4d6', { emissive: '#ffd8a8', emissiveIntensity: 2 }), 0, 0.47, 0));
  const massa = mat('#d9822b', { rough: 0.8 });
  for (let i = 0; i < 6; i++) {
    const cx = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.12, 10), massa);
    cx.position.set(-0.3 + i * 0.11, 0.12, -0.07);
    g.add(cx);
  }
  const pastel = mat('#e8b04a', { rough: 0.7 });
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.03, 12, 1, false, 0, Math.PI), pastel);
    p.position.set(-0.24 + i * 0.16, 0.08, 0.09);
    g.add(p);
  }
  return g;
}

/** Ventilador de teto (as pás ficam num grupo à parte, `pas`, para girar). */
export function ventilador(): { base: THREE.Group; pas: THREE.Group } {
  const base = new THREE.Group();
  base.add(caixa(0.03, 0.45, 0.03, mat('#5c5f66', { metal: 0.6 }), 0, -0.22, 0));
  const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.14, 16), mat('#e9ecef', { rough: 0.5 }));
  motor.position.y = -0.5;
  base.add(motor);
  const pas = new THREE.Group();
  pas.position.y = -0.55;
  for (let i = 0; i < 3; i++) {
    const pa = caixa(0.7, 0.015, 0.16, mat('#8a5a33', { rough: 0.6 }), 0.42, 0, 0);
    const piv = new THREE.Group();
    piv.rotation.y = (i * Math.PI * 2) / 3;
    piv.add(pa);
    pas.add(piv);
  }
  return { base, pas };
}

/** Carro popular parado (pivô no chão, frente para +Z). */
export function carroPopular(cor: string): THREE.Group {
  const g = new THREE.Group();
  const pintura = mat(cor, { rough: 0.35, metal: 0.4 });
  const vidro = mat('#26344a', { rough: 0.1, metal: 0.5 });
  g.add(caixa(1.7, 0.6, 3.8, pintura, 0, 0.6, 0));
  g.add(caixa(1.5, 0.55, 2.0, pintura, 0, 1.17, -0.25));
  g.add(caixa(1.52, 0.42, 1.7, vidro, 0, 1.18, -0.25));
  g.add(caixa(1.4, 0.4, 0.05, vidro, 0, 1.15, 0.76));
  for (const sx of [-0.55, 0.55]) {
    g.add(caixa(0.3, 0.12, 0.05, mat('#fff8db', { emissive: '#fff1b8', emissiveIntensity: 1.5 }), sx, 0.68, 1.91));
    g.add(caixa(0.3, 0.12, 0.05, mat('#c92a2a', { emissive: '#a61e1e', emissiveIntensity: 1 }), sx, 0.7, -1.91));
  }
  const roda = new THREE.CylinderGeometry(0.31, 0.31, 0.22, 16);
  roda.rotateZ(Math.PI / 2);
  for (const [x, z] of [
    [-0.8, 1.2],
    [0.8, 1.2],
    [-0.8, -1.2],
    [0.8, -1.2],
  ]) {
    const r = new THREE.Mesh(roda, mat('#1b1b1b', { rough: 0.9 }));
    r.position.set(x, 0.31, z);
    r.castShadow = true;
    g.add(r);
  }
  return g;
}
