import * as THREE from 'three';
import type { EmpregoId } from '@boteco/shared';
import type { Character } from '../entities/Character';
import { PARTES } from '../entities/pose';

/**
 * Uniformes do M5, vestidos por cima do boneco (filhos das partes: seguem a pose e o ragdoll).
 * A guarda é fictícia: colete azul com faixas e "GUARDA DO BAIRRO" escrito, sem brasão nem insígnia.
 */
const NOME = 'farda_m5';

const mat = (cor: string, rough = 0.7, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: cor, roughness: rough, ...extra });

function texto(linhas: string[], fundo: string, cor: string, w = 256, h = 96): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = fundo;
  g.fillRect(0, 0, w, h);
  g.fillStyle = cor;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const tam = Math.floor(h / (linhas.length + 0.6));
  g.font = `900 ${tam}px system-ui, sans-serif`;
  linhas.forEach((l, i) => g.fillText(l, w / 2, (h / (linhas.length + 1)) * (i + 1), w - 12));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

let texGuarda: THREE.CanvasTexture | null = null;
let texCarrinho: THREE.CanvasTexture | null = null;

/** Casca de roupa (cápsula um tiquinho maior que o tronco). */
function casca(char: Character, cor: THREE.Material, folga = 0.012, corte = 1): THREE.Mesh {
  const t = PARTES.tronco;
  const g = new THREE.CapsuleGeometry(t.raio + folga, t.meiaAltura * 2 * corte, 6, 20);
  const m = new THREE.Mesh(g, cor);
  m.castShadow = true;
  void char;
  return m;
}

/** Aba de boné na frente da cabeça. */
function bone(corCopa: THREE.Material, corAba: THREE.Material): THREE.Group {
  const r = PARTES.cabeca.raio;
  const g = new THREE.Group();
  // copa larga: cobre até o cabelo black e o cacheado
  const copa = new THREE.Mesh(new THREE.SphereGeometry(r * 1.3, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.4), corCopa);
  copa.position.y = 0.02;
  copa.rotation.x = -0.3;
  copa.castShadow = true;
  g.add(copa);
  const aba = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.024, 20, 1, false, -Math.PI / 2, Math.PI), corAba);
  aba.position.set(0, r * 0.7, r * 0.86);
  aba.rotation.x = 0.16;
  aba.castShadow = true;
  g.add(aba);
  return g;
}

/** Tira a farda que estiver e veste a do emprego (null = roupa normal). */
export function vestirFarda(char: Character, emprego: EmpregoId | null): void {
  for (const p of Object.values(char.partes)) for (const f of p.children.filter((c) => c.name === NOME)) p.remove(f);
  if (!emprego) return;
  const t = PARTES.tronco;
  const topo = t.meiaAltura + t.raio;
  const tronco = new THREE.Group();
  const cabeca = new THREE.Group();
  const bracoE = new THREE.Group();
  tronco.name = cabeca.name = bracoE.name = NOME;
  char.partes.tronco.add(tronco);
  // barrigudo: a farda inteira acompanha a pança do boneco
  if (char.aparencia.panca) {
    tronco.scale.set(1.1, 1, 1.22);
    tronco.position.z = 0.025;
  }
  char.partes.cabeca.add(cabeca);
  char.partes.bracoE.add(bracoE);
  const r = PARTES.cabeca.raio;
  const semChapeu = char.aparencia.chapeu !== 'palha';

  if (emprego === 'garcom') {
    // camisa branca, gravata-borboleta e avental preto
    tronco.add(casca(char, mat('#f8f9fa', 0.55)));
    const preto = mat('#16161c', 0.5);
    const laco = new THREE.Group();
    for (const s of [-1, 1]) {
      const asa = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.08, 4), preto);
      asa.rotation.z = (s * Math.PI) / 2;
      asa.position.x = s * 0.04;
      laco.add(asa);
    }
    laco.add(new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), preto));
    laco.position.set(0, topo - 0.08, t.raio * 0.86);
    tronco.add(laco);
    const avental = new THREE.Mesh(new THREE.CylinderGeometry(t.raio + 0.03, t.raio + 0.05, 0.34, 18, 1, true, -1.15, 2.3), mat('#212529', 0.8, { side: THREE.DoubleSide }));
    avental.position.y = -t.meiaAltura - 0.07;
    avental.rotation.y = -Math.PI / 2 + Math.PI / 2;
    tronco.add(avental);
    // pano de prato no ombro
    const pano = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.2, 0.02), mat('#e03131', 0.9));
    pano.position.set(t.raio * 0.55, topo - 0.12, -0.02);
    pano.rotation.z = 0.25;
    tronco.add(pano);
  } else if (emprego === 'gcm') {
    // camisa azul-marinho, colete escuro com faixas refletivas e o nome atrás (sem brasão)
    tronco.add(casca(char, mat('#25395f', 0.6)));
    const colete = casca(char, mat('#1b2536', 0.75), 0.03, 0.85);
    colete.position.y = -0.02;
    tronco.add(colete);
    const faixa = mat('#ffe066', 0.3, { emissive: '#5c4d00', emissiveIntensity: 0.25 });
    for (const y of [-0.1, 0.06]) {
      const a = new THREE.Mesh(new THREE.CylinderGeometry(t.raio + 0.036, t.raio + 0.036, 0.035, 22, 1, true), faixa);
      a.position.y = y;
      tronco.add(a);
    }
    texGuarda ??= texto(['GUARDA', 'DO BAIRRO'], '#1b2536', '#ffe066');
    const costas = new THREE.Mesh(
      new THREE.CylinderGeometry(t.raio + 0.038, t.raio + 0.038, 0.13, 16, 1, true, Math.PI - 0.75, 1.5),
      new THREE.MeshStandardMaterial({ map: texGuarda, roughness: 0.6, side: THREE.DoubleSide }),
    );
    costas.position.y = 0.18;
    tronco.add(costas);
    // rádio no peito
    const radio = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.035), mat('#111', 0.4));
    radio.position.set(-0.1, 0.12, t.raio + 0.035);
    tronco.add(radio);
    const antena = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.08), mat('#111'));
    antena.position.set(-0.115, 0.2, t.raio + 0.035);
    tronco.add(antena);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 4), new THREE.MeshBasicMaterial({ color: '#40c057' }));
    led.position.set(-0.09, 0.16, t.raio + 0.054);
    tronco.add(led);
    if (semChapeu) cabeca.add(bone(mat('#25395f', 0.6), mat('#141b29', 0.5)));
    // lanterna na mão esquerda
    const lant = new THREE.Group();
    lant.name = 'lanterna';
    const corpo = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.16, 10), mat('#343a40', 0.35, { metalness: 0.5 }));
    lant.add(corpo);
    const vidro = new THREE.Mesh(new THREE.CircleGeometry(0.028, 12), new THREE.MeshBasicMaterial({ color: '#fff3bf' }));
    vidro.position.y = -0.081;
    vidro.rotation.x = Math.PI / 2;
    lant.add(vidro);
    lant.position.set(0, -PARTES.bracoE.meiaAltura - PARTES.bracoE.raio * 0.7, 0.05);
    lant.rotation.x = -1.2;
    bracoE.add(lant);
  } else if (emprego === 'ambulante') {
    // ambulante: boné vermelho e avental listrado
    const listra = document.createElement('canvas');
    listra.width = 64;
    listra.height = 8;
    const g = listra.getContext('2d')!;
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? '#ffffff' : '#2f9e44';
      g.fillRect(i * 8, 0, 8, 8);
    }
    const tl = new THREE.CanvasTexture(listra);
    tl.colorSpace = THREE.SRGBColorSpace;
    const avental = new THREE.Mesh(
      new THREE.CylinderGeometry(t.raio + 0.025, t.raio + 0.05, 0.52, 18, 1, true, -1.1, 2.2),
      new THREE.MeshStandardMaterial({ map: tl, roughness: 0.85, side: THREE.DoubleSide }),
    );
    avental.position.y = -0.05;
    tronco.add(avental);
    const bolso = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.02), mat('#2f9e44', 0.8));
    bolso.position.set(0, -0.14, t.raio + 0.04);
    tronco.add(bolso);
    if (semChapeu) cabeca.add(bone(mat('#e03131', 0.6), mat('#ffffff', 0.6)));
  }
  void r;
}

/** Ponto de luz da lanterna (no mundo) para o SpotLight. */
export function pontaLanterna(char: Character, out: THREE.Vector3): THREE.Vector3 | null {
  const l = char.partes.bracoE.getObjectByName('lanterna');
  if (!l) return null;
  return l.getWorldPosition(out);
}

/** Carrinho de milho, pipoca e picolé (só visual; vai na frente de quem empurra). */
export function criarCarrinho(): THREE.Group {
  const g = new THREE.Group();
  const madeira = mat('#e9ecef', 0.5);
  const verde = mat('#2f9e44', 0.55);
  const metal = mat('#adb5bd', 0.3, { metalness: 0.6 });
  const caixa = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.55), madeira);
  caixa.position.y = 0.62;
  caixa.castShadow = true;
  g.add(caixa);
  texCarrinho ??= texto(['MILHO • PIPOCA', 'PICOLÉ'], '#2f9e44', '#ffffff', 512, 160);
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.3), new THREE.MeshStandardMaterial({ map: texCarrinho, roughness: 0.6 }));
    p.position.set(0, 0.62, s * 0.278);
    if (s < 0) p.rotation.y = Math.PI;
    g.add(p);
  }
  const tampa = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.05, 0.59), verde);
  tampa.position.y = 0.92;
  g.add(tampa);
  // vitrine da pipoca e panela do milho
  const vitrine = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.34), new THREE.MeshStandardMaterial({ color: '#fff9db', transparent: true, opacity: 0.55, roughness: 0.05 }));
  vitrine.position.set(-0.2, 1.1, 0);
  g.add(vitrine);
  const pipoca = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.3), mat('#ffe8a3', 0.95));
  pipoca.position.set(-0.2, 1.0, 0);
  g.add(pipoca);
  const panela = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.18, 16), metal);
  panela.position.set(0.22, 1.04, 0);
  g.add(panela);
  for (let i = 0; i < 3; i++) {
    const espiga = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.12, 4, 8), mat('#fcc419', 0.7));
    espiga.position.set(0.18 + i * 0.04, 1.17, -0.04 + i * 0.03);
    espiga.rotation.z = 0.3 - i * 0.2;
    g.add(espiga);
  }
  // rodas, alça e guarda-sol listrado
  for (const s of [-1, 1]) {
    const roda = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 16), mat('#212529', 0.8));
    roda.rotation.x = Math.PI / 2;
    roda.position.set(0.25, 0.17, s * 0.3);
    g.add(roda);
    const pe = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.35), metal);
    pe.position.set(-0.38, 0.18, s * 0.22);
    g.add(pe);
  }
  const alca = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.6), metal);
  alca.rotation.x = Math.PI / 2;
  alca.position.set(-0.62, 0.95, 0);
  g.add(alca);
  for (const s of [-1, 1]) {
    const braco = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.22), metal);
    braco.rotation.z = Math.PI / 2;
    braco.position.set(-0.52, 0.92, s * 0.25);
    g.add(braco);
  }
  const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.2), metal);
  haste.position.set(0.05, 1.5, 0);
  g.add(haste);
  const gomos = 8;
  for (let i = 0; i < gomos; i++) {
    const gomo = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.32, 3, 1, true, (i / gomos) * Math.PI * 2, (Math.PI * 2) / gomos), mat(i % 2 ? '#ffffff' : '#e03131', 0.7, { side: THREE.DoubleSide }));
    gomo.position.set(0.05, 2.12, 0);
    gomo.castShadow = true;
    g.add(gomo);
  }
  return g;
}

/** Orelhão do beco (onde o aviãozinho pega a encomenda). */
export function criarOrelhao(): THREE.Group {
  const g = new THREE.Group();
  const laranja = mat('#f08c00', 0.45);
  const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.1, 10), mat('#868e96', 0.4, { metalness: 0.5 }));
  poste.position.y = 1.05;
  g.add(poste);
  // a concha: meia-esfera achatada, aberta para a frente
  const concha = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 12, Math.PI * 0.15, Math.PI * 1.7, 0, Math.PI * 0.62), laranja);
  concha.scale.set(1, 1.25, 1);
  concha.position.set(0, 1.5, -0.1);
  concha.material.side = THREE.DoubleSide;
  concha.castShadow = true;
  g.add(concha);
  const aparelho = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 0.12), mat('#dee2e6', 0.5));
  aparelho.position.set(0, 1.4, -0.32);
  g.add(aparelho);
  const fone = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.16, 4, 8), mat('#212529'));
  fone.position.set(-0.17, 1.42, -0.27);
  g.add(fone);
  return g;
}

/** Xadrez da Guarda: gaiolinha de grade na frente da base (cômico, sem nada de cela real). */
export function criarXadrez(): THREE.Group {
  const g = new THREE.Group();
  const ferro = mat('#495057', 0.35, { metalness: 0.7 });
  const L = 1.5;
  const H = 2.1;
  for (let i = 0; i <= 6; i++) {
    const k = -L / 2 + (L * i) / 6;
    for (const [x, z] of [
      [k, -L / 2],
      [k, L / 2],
      [-L / 2, k],
      [L / 2, k],
    ]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, H, 6), ferro);
      b.position.set(x, H / 2, z);
      g.add(b);
    }
  }
  for (const y of [0.05, H]) {
    const q = new THREE.Mesh(new THREE.BoxGeometry(L + 0.08, 0.06, L + 0.08), ferro);
    q.position.y = y;
    g.add(q);
  }
  const placa = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.32), new THREE.MeshStandardMaterial({ map: texto(['XADREZ', 'pense no que fez'], '#1b2536', '#ffe066', 300, 90), roughness: 0.6 }));
  placa.position.set(0, H + 0.25, L / 2 + 0.01);
  g.add(placa);
  return g;
}

/** Plaquinha da licença pendurada no carrinho (some sem licença). */
export function placaLicenca(): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.12), new THREE.MeshStandardMaterial({ map: texto(['LICENÇA', 'EM DIA ✓'], '#fff3bf', '#5c4d00', 200, 110), roughness: 0.6, side: THREE.DoubleSide }));
  m.position.set(0.47, 0.75, 0);
  m.rotation.y = Math.PI / 2;
  m.name = 'licenca';
  return m;
}
