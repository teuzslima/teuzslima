import * as THREE from 'three';

/** Texturas geradas em canvas: placas, pichações, asfalto e "poça de luz" dos postes. */

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function tex(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const FONTE = '"Baloo 2", "Nunito", "Arial Rounded MT Bold", system-ui, sans-serif';

/** Letreiro luminoso (estilo neon/acrílico iluminado). */
export function letreiro(texto: string, sub: string | null, opts: { fundo: string; cor: string; borda?: string; w?: number; h?: number }): THREE.CanvasTexture {
  const w = opts.w ?? 1024;
  const h = opts.h ?? 256;
  const [c, g] = canvas(w, h);
  g.fillStyle = opts.fundo;
  g.beginPath();
  g.roundRect(6, 6, w - 12, h - 12, 36);
  g.fill();
  if (opts.borda) {
    g.lineWidth = 10;
    g.strokeStyle = opts.borda;
    g.stroke();
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = opts.cor;
  g.shadowColor = opts.cor;
  g.shadowBlur = 18;
  const tamanho = sub ? h * 0.42 : h * 0.55;
  g.font = `800 ${tamanho}px ${FONTE}`;
  ajustar(g, texto, w * 0.9, tamanho);
  g.fillText(texto, w / 2, sub ? h * 0.4 : h / 2);
  if (sub) {
    g.shadowBlur = 0;
    g.font = `600 ${h * 0.17}px ${FONTE}`;
    ajustar(g, sub, w * 0.9, h * 0.17, 600);
    g.fillText(sub, w / 2, h * 0.77);
  }
  return tex(c);
}

function ajustar(g: CanvasRenderingContext2D, texto: string, max: number, tamanho: number, peso = 800) {
  let t = tamanho;
  while (g.measureText(texto).width > max && t > 10) {
    t *= 0.92;
    g.font = `${peso} ${t}px ${FONTE}`;
  }
}

const PICHOS = ['OXE!', 'SERGIPE É MASSA', 'ARRETADO', 'VAI DAR BOM', 'CAJU 4EVER', 'Ó O GELO!', 'ZÉ ♥ CIÇA', 'BORA PRO BAR', 'EITA', 'VOLTA LOGO, MAINHA', 'NÃO JOGUE LIXO, VISSE?', 'SAUDADE DO VERÃO'];
const CORES_SPRAY = ['#ff4fa3', '#41e0ff', '#ffe14d', '#7dff6a', '#ff7a3d', '#c48bff', '#ffffff'];

/** Muro pintado com pichações aleatórias (determinístico pela semente). */
export function muroPichado(seed: number, base = '#d9cdb8'): THREE.CanvasTexture {
  const [c, g] = canvas(1024, 256);
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  g.fillStyle = base;
  g.fillRect(0, 0, 1024, 256);
  // manchas de umidade
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(60,50,40,${0.03 + r() * 0.06})`;
    g.beginPath();
    g.ellipse(r() * 1024, 200 + r() * 80, 40 + r() * 90, 20 + r() * 40, 0, 0, Math.PI * 2);
    g.fill();
  }
  // faixa de barra pintada embaixo
  g.fillStyle = 'rgba(120,80,60,0.35)';
  g.fillRect(0, 210, 1024, 46);
  for (let i = 0; i < 4; i++) {
    const txt = PICHOS[Math.floor(r() * PICHOS.length)];
    const cor = CORES_SPRAY[Math.floor(r() * CORES_SPRAY.length)];
    g.save();
    g.translate(80 + i * 240 + r() * 40, 90 + r() * 90);
    g.rotate((r() - 0.5) * 0.35);
    g.font = `900 ${34 + r() * 34}px ${FONTE}`;
    g.lineWidth = 8;
    g.strokeStyle = 'rgba(20,20,30,0.8)';
    g.strokeText(txt, 0, 0);
    g.fillStyle = cor;
    g.fillText(txt, 0, 0);
    g.restore();
  }
  // rabiscos
  for (let i = 0; i < 6; i++) {
    g.strokeStyle = CORES_SPRAY[Math.floor(r() * CORES_SPRAY.length)];
    g.lineWidth = 3 + r() * 4;
    g.beginPath();
    let x = r() * 1024;
    let y = r() * 200;
    g.moveTo(x, y);
    for (let k = 0; k < 6; k++) g.lineTo((x += (r() - 0.5) * 80), (y += (r() - 0.5) * 60));
    g.stroke();
  }
  const t = tex(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Asfalto com faixa central tracejada amarela gasta. */
export function asfalto(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#2b2a33';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2500; i++) {
    const v = 30 + Math.random() * 40;
    g.fillStyle = `rgba(${v},${v},${v + 8},0.5)`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  // remendos
  for (let i = 0; i < 3; i++) {
    g.fillStyle = 'rgba(20,20,25,0.5)';
    g.fillRect(Math.random() * 200, Math.random() * 200, 30 + Math.random() * 50, 20 + Math.random() * 40);
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function faixaCentral(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 32);
  g.clearRect(0, 0, 256, 32);
  g.fillStyle = 'rgba(240,200,60,0.75)';
  g.fillRect(0, 8, 150, 16);
  const t = tex(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Ladrilho (calçada portuguesa simplificada / piso do bar). */
export function ladrilho(a: string, b: string, n = 8): THREE.CanvasTexture {
  const [c, g] = canvas(256, 256);
  const s = 256 / n;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      g.fillStyle = (i + j) % 2 ? a : b;
      g.fillRect(i * s, j * s, s, s);
    }
  g.strokeStyle = 'rgba(0,0,0,0.15)';
  for (let i = 0; i <= n; i++) {
    g.beginPath();
    g.moveTo(i * s, 0);
    g.lineTo(i * s, 256);
    g.moveTo(0, i * s);
    g.lineTo(256, i * s);
    g.stroke();
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Calçada de pedra portuguesa em ondas (homenagem às calçadas de beira-mar). */
export function calcadaOndas(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#cfc8bb';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#4a4752';
  g.lineWidth = 18;
  for (let k = -1; k < 4; k++) {
    g.beginPath();
    for (let x = 0; x <= 256; x += 4) {
      const y = k * 80 + 40 + Math.sin((x / 256) * Math.PI * 2) * 22;
      if (x === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Gradiente radial usado como "poça de luz" no chão embaixo dos postes. */
export function pocaDeLuz(): THREE.CanvasTexture {
  const [c, g] = canvas(128, 128);
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,200,120,0.85)');
  grd.addColorStop(0.45, 'rgba(255,170,80,0.35)');
  grd.addColorStop(1, 'rgba(255,140,60,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return tex(c);
}

/** Listras do toldo. */
export function listras(a: string, b: string): THREE.CanvasTexture {
  const [c, g] = canvas(256, 64);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? a : b;
    g.fillRect(i * 32, 0, 32, 64);
  }
  const t = tex(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Tela da TV (placeholder até o sistema de canais do M4). */
export function telaTV(): THREE.CanvasTexture {
  const [c, g] = canvas(512, 288);
  const grd = g.createLinearGradient(0, 0, 0, 288);
  grd.addColorStop(0, '#2f9e44');
  grd.addColorStop(1, '#1b6b2c');
  g.fillStyle = grd;
  g.fillRect(0, 0, 512, 288);
  g.strokeStyle = 'rgba(255,255,255,0.7)';
  g.lineWidth = 4;
  g.strokeRect(30, 30, 452, 228);
  g.beginPath();
  g.moveTo(256, 30);
  g.lineTo(256, 258);
  g.stroke();
  g.beginPath();
  g.arc(256, 144, 40, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = 'rgba(0,0,0,0.65)';
  g.fillRect(14, 12, 250, 40);
  g.fillStyle = '#fff';
  g.font = `800 26px ${FONTE}`;
  g.fillText('CAJU FC 2 x 1 SIRI EC', 24, 41);
  g.fillStyle = '#ffd43b';
  g.fillText("78'", 210, 41);
  return tex(c);
}
