import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mat } from '../assets/AssetRegistry';

/**
 * Modelos 3D feitos em código (estilo brinquedo de vinil: cantos arredondados, plástico brilhante).
 * Convenção: origem no centro da base, frente em +Z, 1 unidade = 1 m.
 * Marcas são todas fictícias ("Siri Lager").
 */

const FONTE = '"Baloo 2", "Nunito", "Arial Rounded MT Bold", system-ui, sans-serif';

function rbox(w: number, h: number, d: number, raio: number, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const r = Math.min(raio, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, r < 0.015 ? 1 : 2, r), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function tubo(pontos: [number, number, number][], raio: number, m: THREE.Material, seg = 14): THREE.Mesh {
  const curva = new THREE.CatmullRomCurve3(pontos.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curva, seg, raio, 6, false), m);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function torno(perfil: [number, number][], m: THREE.Material, seg = 12): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), seg), m);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// ───────────── texturas de marca fictícia ─────────────

const cacheTex = new Map<string, THREE.CanvasTexture>();
function texRotulo(tipo: 'garrafa' | 'mesa' | 'viatura'): THREE.CanvasTexture {
  let t = cacheTex.get(tipo);
  if (t) return t;
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  if (tipo === 'garrafa') {
    c.width = 256;
    c.height = 96;
    g.fillStyle = '#f3e6c4';
    g.fillRect(0, 0, 256, 96);
    g.fillStyle = '#c92a2a';
    g.fillRect(0, 0, 256, 10);
    g.fillRect(0, 86, 256, 10);
    g.font = `800 40px ${FONTE}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('SIRI', 64, 44);
    g.fillText('SIRI', 192, 44);
    g.font = `600 16px ${FONTE}`;
    g.fillStyle = '#7a1d1d';
    g.fillText('LAGER', 64, 72);
    g.fillText('LAGER', 192, 72);
  } else if (tipo === 'mesa') {
    c.width = c.height = 256;
    g.fillStyle = '#c92a2a';
    g.beginPath();
    g.arc(128, 128, 120, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#ffd43b';
    g.lineWidth = 10;
    g.stroke();
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `800 70px ${FONTE}`;
    g.fillText('SIRI', 128, 112);
    g.font = `700 30px ${FONTE}`;
    g.fillText('LAGER', 128, 165);
    // siri estilizado
    g.fillStyle = '#ffd43b';
    g.beginPath();
    g.ellipse(128, 58, 26, 14, 0, 0, Math.PI * 2);
    g.fill();
  } else {
    c.width = 512;
    c.height = 64;
    g.fillStyle = '#1f3a68';
    g.fillRect(0, 0, 512, 64);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `800 36px ${FONTE}`;
    g.fillText('GUARDA MUNICIPAL', 256, 34);
  }
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  cacheTex.set(tipo, t);
  return t;
}

// ───────────── cadeira de plástico de bar (monobloco com braço) ─────────────

export function cadeiraPlastico(): THREE.Group {
  const g = new THREE.Group();
  const am = mat('#f2b705', { rough: 0.32 });
  const amEscuro = mat('#c98f00', { rough: 0.4 });
  const yAss = 0.44;

  // assento com aba na frente e frisos
  g.add(rbox(0.5, 0.045, 0.46, 0.02, am, 0, yAss, 0.02));
  g.add(rbox(0.5, 0.07, 0.035, 0.014, am, 0, yAss - 0.03, 0.245));
  for (let i = -2; i <= 2; i++) g.add(rbox(0.014, 0.006, 0.12, 0.003, amEscuro, i * 0.06, yAss + 0.024, 0.13));

  // pernas largas, levemente abertas
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const perna = rbox(0.08, 0.46, 0.09, 0.025, am, sx * 0.225, 0.215, sz * 0.195);
      perna.rotation.z = sx * 0.07;
      perna.rotation.x = -sz * 0.06;
      g.add(perna);
    }

  // encosto em concha (pedaço de cilindro), inclinado para trás
  const encosto = new THREE.Group();
  encosto.position.set(0, yAss, -0.2);
  encosto.rotation.x = -0.14;
  const R = 0.42;
  const abre = 0.62;
  const concha = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R, 0.36, 22, 1, true, Math.PI - abre, abre * 2),
    new THREE.MeshStandardMaterial({ color: '#f2b705', roughness: 0.32, side: THREE.DoubleSide }),
  );
  concha.position.set(0, 0.19, R);
  concha.castShadow = concha.receiveShadow = true;
  encosto.add(concha);
  // borda arredondada em cima e painel em baixo-relevo
  const borda: [number, number, number][] = [];
  for (let i = 0; i <= 10; i++) {
    const t = Math.PI - abre + (i / 10) * abre * 2;
    borda.push([R * Math.sin(t), 0.37, R + R * Math.cos(t)]);
  }
  encosto.add(tubo(borda, 0.022, am));
  const painel: [number, number, number][] = [];
  for (let i = 0; i <= 8; i++) {
    const t = Math.PI - abre * 0.55 + (i / 8) * abre * 1.1;
    painel.push([R * 0.985 * Math.sin(t), 0.27, R + R * 0.985 * Math.cos(t)]);
  }
  encosto.add(tubo(painel, 0.006, amEscuro, 12));
  g.add(encosto);

  // braços: saem do encosto e descem na perna da frente
  for (const s of [-1, 1]) {
    g.add(
      tubo(
        [
          [s * 0.245, 0.7, -0.15],
          [s * 0.275, 0.635, -0.02],
          [s * 0.28, 0.625, 0.13],
          [s * 0.27, 0.58, 0.215],
          [s * 0.245, 0.46, 0.235],
        ],
        0.024,
        am,
      ),
    );
    g.add(rbox(0.065, 0.024, 0.24, 0.011, am, s * 0.279, 0.637, 0.05));
  }
  return g;
}

// ───────────── mesa de plástico ─────────────

export function mesaPlastico(): THREE.Group {
  const g = new THREE.Group();
  const am = mat('#f2b705', { rough: 0.32 });
  g.add(rbox(0.74, 0.04, 0.74, 0.018, am, 0, 0.73, 0));
  for (const [w, d, x, z] of [
    [0.7, 0.025, 0, 0.345],
    [0.7, 0.025, 0, -0.345],
    [0.025, 0.7, 0.345, 0],
    [0.025, 0.7, -0.345, 0],
  ])
    g.add(rbox(w, 0.07, d, 0.01, am, x, 0.685, z));
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const p = rbox(0.075, 0.7, 0.075, 0.025, am, sx * 0.305, 0.35, sz * 0.305);
      p.rotation.z = sx * 0.05;
      p.rotation.x = -sz * 0.05;
      g.add(p);
    }
  const logo = new THREE.Mesh(new THREE.CircleGeometry(0.17, 32), new THREE.MeshStandardMaterial({ map: texRotulo('mesa'), roughness: 0.4 }));
  logo.rotation.x = -Math.PI / 2;
  logo.position.y = 0.7515;
  logo.receiveShadow = true;
  g.add(logo);
  return g;
}

// ───────────── garrafa 600 ml âmbar ─────────────

const PERFIL_GARRAFA: [number, number][] = [
  [0, 0],
  [0.034, 0],
  [0.039, 0.006],
  [0.039, 0.135],
  [0.036, 0.158],
  [0.024, 0.188],
  [0.0155, 0.212],
  [0.0145, 0.243],
  [0.0175, 0.246],
  [0.0175, 0.254],
  [0, 0.254],
];

export function garrafa(): THREE.Group {
  const g = new THREE.Group();
  const vidro = new THREE.MeshStandardMaterial({ color: '#6b3410', roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.9 });
  g.add(torno(PERFIL_GARRAFA, vidro, 14));
  const rot = new THREE.Mesh(new THREE.CylinderGeometry(0.0396, 0.0396, 0.065, 14, 1, true), new THREE.MeshStandardMaterial({ map: texRotulo('garrafa'), roughness: 0.6 }));
  rot.position.y = 0.085;
  g.add(rot);
  const colarinho = new THREE.Mesh(new THREE.CylinderGeometry(0.0158, 0.019, 0.022, 12, 1, true), mat('#c92a2a', { rough: 0.5 }));
  colarinho.position.y = 0.205;
  g.add(colarinho);
  const tampa = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 12), mat('#d4a62a', { metal: 0.7, rough: 0.3 }));
  tampa.position.y = 0.258;
  g.add(tampa);
  return g;
}

// ───────────── engradado com 12 garrafas ─────────────

export function caixaCerveja(): THREE.Group {
  const g = new THREE.Group();
  const verm = mat('#d62828', { rough: 0.38 });
  const escuro = mat('#7a1010', { rough: 0.6 });
  const W = 0.42;
  const D = 0.31;
  const H = 0.27;
  g.add(rbox(W, 0.02, D, 0.008, verm, 0, 0.01, 0));
  g.add(rbox(W, H, 0.022, 0.009, verm, 0, H / 2, D / 2 - 0.011));
  g.add(rbox(W, H, 0.022, 0.009, verm, 0, H / 2, -D / 2 + 0.011));
  g.add(rbox(0.022, H, D, 0.009, verm, W / 2 - 0.011, H / 2, 0));
  g.add(rbox(0.022, H, D, 0.009, verm, -W / 2 + 0.011, H / 2, 0));
  // alças vazadas (rebaixo escuro) e frisos
  for (const s of [-1, 1]) {
    g.add(rbox(0.006, 0.045, 0.14, 0.006, escuro, s * (W / 2 + 0.001), H - 0.05, 0));
    for (let i = -2; i <= 2; i++) g.add(rbox(0.05, 0.11, 0.006, 0.003, escuro, i * 0.075, 0.09, s * (D / 2 + 0.001)));
  }
  g.add(rbox(W + 0.006, 0.03, D + 0.006, 0.01, mat('#ffd43b', { rough: 0.4 }), 0, H - 0.005, 0));
  // gargalos aparecendo
  const vidro = mat('#6b3410', { rough: 0.15, metal: 0.1 });
  const ouro = mat('#d4a62a', { metal: 0.7, rough: 0.3 });
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) {
      const x = -0.15 + i * 0.1;
      const z = -0.095 + j * 0.095;
      const pescoco = torno(
        [
          [0, 0.2],
          [0.024, 0.2],
          [0.016, 0.24],
          [0.0145, 0.3],
          [0.0175, 0.303],
          [0.0175, 0.31],
          [0, 0.31],
        ],
        vidro,
        10,
      );
      pescoco.position.set(x, 0, z);
      g.add(pescoco);
      const tampa = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 10), ouro);
      tampa.position.set(x, 0.315, z);
      g.add(tampa);
    }
  return g;
}

// ───────────── cone de trânsito ─────────────

export function cone(): THREE.Group {
  const g = new THREE.Group();
  const lar = mat('#ff6a1a', { rough: 0.45 });
  g.add(rbox(0.4, 0.035, 0.4, 0.012, lar, 0, 0.0175, 0));
  const rEm = (y: number) => 0.155 - ((y - 0.035) * 0.12) / 0.64;
  g.add(
    torno(
      [
        [0, 0.035],
        [0.155, 0.035],
        [0.035, 0.675],
        [0.028, 0.69],
        [0, 0.69],
      ],
      lar,
      20,
    ),
  );
  const branco = mat('#f8f9fa', { emissive: '#ffffff', emissiveIntensity: 0.25, rough: 0.3 });
  for (const [y0, y1] of [
    [0.28, 0.36],
    [0.44, 0.5],
  ]) {
    const faixa = new THREE.Mesh(new THREE.CylinderGeometry(rEm(y1) + 0.002, rEm(y0) + 0.002, y1 - y0, 20, 1, true), branco);
    faixa.position.y = (y0 + y1) / 2;
    g.add(faixa);
  }
  return g;
}

// ───────────── lixeira de calçada ─────────────

export function lixeira(): THREE.Group {
  const g = new THREE.Group();
  const verde = mat('#2b8a3e', { rough: 0.45 });
  g.add(
    torno(
      [
        [0, 0],
        [0.22, 0],
        [0.235, 0.02],
        [0.265, 0.78],
        [0.28, 0.8],
        [0.28, 0.82],
        [0, 0.82],
      ],
      verde,
      20,
    ),
  );
  const tampa = torno(
    [
      [0, 0.82],
      [0.29, 0.82],
      [0.29, 0.85],
      [0.2, 0.9],
      [0, 0.91],
    ],
    mat('#237032', { rough: 0.5 }),
    20,
  );
  g.add(tampa);
  g.add(rbox(0.16, 0.03, 0.05, 0.012, mat('#1b5e2a'), 0, 0.92, 0));
  // símbolo de reciclagem simplificado (faixa branca)
  const faixa = new THREE.Mesh(new THREE.CylinderGeometry(0.258, 0.252, 0.06, 20, 1, true), mat('#f1f3f5', { rough: 0.4 }));
  faixa.position.y = 0.55;
  g.add(faixa);
  return g;
}

// ───────────── viatura (fictícia, sem brasão) ─────────────

export function viatura(): THREE.Group {
  const g = new THREE.Group();
  const branco = mat('#f4f5f7', { rough: 0.28, metal: 0.15 });
  const vidro = mat('#1d2633', { rough: 0.08, metal: 0.5 });
  const preto = mat('#1a1a1e', { rough: 0.8 });
  const cinza = mat('#9aa1ab', { rough: 0.35, metal: 0.6 });
  // carroceria
  g.add(rbox(1.78, 0.6, 4.15, 0.16, branco, 0, 0.62, 0));
  g.add(rbox(1.6, 0.55, 2.15, 0.2, vidro, 0, 1.12, -0.25));
  g.add(rbox(1.5, 0.1, 1.85, 0.05, branco, 0, 1.42, -0.25));
  // colunas entre vidros
  for (const s of [-1, 1]) g.add(rbox(0.06, 0.5, 0.08, 0.02, branco, s * 0.79, 1.12, -0.2));
  // faixa azul com letreiro dos dois lados
  const texto = new THREE.MeshStandardMaterial({ map: texRotulo('viatura'), roughness: 0.4 });
  for (const s of [-1, 1]) {
    const faixa = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.2), texto);
    faixa.position.set(s * 0.891, 0.62, 0);
    faixa.rotation.y = (s * Math.PI) / 2;
    g.add(faixa);
  }
  // para-choques, faróis e lanternas
  g.add(rbox(1.82, 0.18, 0.14, 0.06, preto, 0, 0.42, 2.07));
  g.add(rbox(1.82, 0.18, 0.14, 0.06, preto, 0, 0.42, -2.07));
  const farol = mat('#fff7d6', { emissive: '#fff2c0', emissiveIntensity: 1.6 });
  const lanterna = mat('#ff4040', { emissive: '#ff2020', emissiveIntensity: 1.2 });
  for (const s of [-1, 1]) {
    g.add(rbox(0.34, 0.13, 0.04, 0.03, farol, s * 0.6, 0.72, 2.08));
    g.add(rbox(0.3, 0.12, 0.04, 0.03, lanterna, s * 0.62, 0.75, -2.08));
    g.add(rbox(0.12, 0.08, 0.06, 0.02, branco, s * 0.92, 1.0, 0.7)); // retrovisor
  }
  // giroflex
  g.add(rbox(0.9, 0.08, 0.26, 0.03, preto, 0, 1.5, -0.1));
  g.add(rbox(0.4, 0.12, 0.22, 0.05, mat('#ff3b3b', { emissive: '#ff2020', emissiveIntensity: 2.5 }), -0.22, 1.58, -0.1));
  g.add(rbox(0.4, 0.12, 0.22, 0.05, mat('#3b7bff', { emissive: '#2060ff', emissiveIntensity: 2.5 }), 0.22, 1.58, -0.1));
  // rodas
  for (const [x, z] of [
    [0.82, 1.35],
    [-0.82, 1.35],
    [0.82, -1.35],
    [-0.82, -1.35],
  ]) {
    const pneu = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 18), preto);
    pneu.rotation.z = Math.PI / 2;
    pneu.position.set(x, 0.33, z);
    pneu.castShadow = true;
    const calota = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.245, 14), cinza);
    calota.rotation.z = Math.PI / 2;
    calota.position.set(x, 0.33, z);
    g.add(pneu, calota);
  }
  return g;
}
