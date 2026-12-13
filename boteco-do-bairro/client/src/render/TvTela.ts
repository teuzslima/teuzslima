import * as THREE from 'three';
import { MUSICAS, mulberry32, noAr, placar, type NoAr } from '@boteco/shared';

const W = 512;
const H = 288;
const FONTE = '"Baloo 2", system-ui, sans-serif';

const NOVELA = [
  ['Dona Cida', 'Você nunca me disse que o cajueiro era seu, Raimundo!'],
  ['Raimundo', 'Era da minha vó, Cida. E da vó dela antes.'],
  ['Dona Cida', 'Então a herança… é um pé de caju?'],
  ['Raimundo', 'Um pé de caju e uma dívida no Bar do Sêo Zé.'],
  ['Dona Cida', 'Eu sabia! Fiado só amanhã, Raimundo. Só amanhã!'],
  ['Raimundo', 'Cida, olha pra mim… eu mudei.'],
  ['Dona Cida', 'Mudou de bar, isso sim.'],
  ['Raimundo', 'Vamos fugir pra Coroa do Meio, só nós dois.'],
  ['Dona Cida', 'De moto? Com esse farol queimado?'],
  ['Raimundo', 'O farol da praça ilumina a gente, meu amor.'],
];

const MANCHETES = [
  'Cajueiro da praça bate recorde de safra',
  'Farol ganha pintura nova e vira ponto de selfie',
  'Sêo Zé jura que a cerveja nunca esteve tão gelada',
  'Taça do Bairro: final promete casa cheia no bar',
  'Morador perde a chave e acha no balde de gelo',
  'Posto Pelox inaugura calibrador que fala "obrigado"',
  'Forró na praça vai até as 22h, avisa a prefeitura',
];

const COMERCIAIS = [
  { t: 'CAJUÍNA FAROL', s: 'A mais gelada da orla', f: '#ffd43b', c: '#c92a2a' },
  { t: 'COLCHÕES SONO BOM', s: 'Durma como quem não bebeu', f: '#1c7ed6', c: '#ffffff' },
  { t: 'ZÉ ÓTICA', s: 'Pra ver o farol em dobro só se quiser', f: '#2b8a3e', c: '#ffe066' },
  { t: 'MERCADINHO ARRETADO', s: 'Promoção de caldinho toda sexta', f: '#f08c00', c: '#212529' },
];

/**
 * Tela da TV do bar: desenha o programa que está no ar (mesmo trecho para todo mundo)
 * num canvas, ou toca o vídeo da mídia, se ela tiver `url`.
 */
export class TvTela {
  private canvas = document.createElement('canvas');
  private g: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private video: HTMLVideoElement | null = null;
  private videoTex: THREE.VideoTexture | null = null;
  private videoUrl = '';
  private canalAntes = '';
  private trocouEm = -10;
  private acum = 0;
  private golVisto = '';
  /** Saiu um gol agora (para tocar a torcida). */
  aoGol: () => void = () => {};

  constructor(private tela: THREE.Mesh) {
    this.canvas.width = W;
    this.canvas.height = H;
    this.g = this.canvas.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    (tela.material as THREE.MeshBasicMaterial).map = this.tex;
    (tela.material as THREE.MeshBasicMaterial).needsUpdate = true;
  }

  /** `ms`: relógio do servidor; `perto`: distância da câmera (longe atualiza menos). */
  update(dt: number, ms: number, canalId: string, distancia: number, tempo: number): void {
    if (canalId !== this.canalAntes) {
      this.canalAntes = canalId;
      this.trocouEm = tempo;
    }
    this.acum += dt;
    const intervalo = distancia < 25 ? 1 / 15 : 0.5;
    if (this.acum < intervalo) return;
    this.acum = 0;
    const ar = noAr(canalId, ms);
    if (!ar) return;
    if (ar.midia.url && this.usarVideo(ar)) return;
    this.pararVideo();
    const g = this.g;
    g.save();
    switch (ar.midia.tipo) {
      case 'futebol':
        this.futebol(ar, ms);
        break;
      case 'novela':
        this.novela(ar, ms);
        break;
      case 'clipe':
        this.clipe(ar, ms);
        break;
      case 'jornal':
        this.jornal(ar, ms);
        break;
      case 'comercial':
        this.comercial(ar);
        break;
      case 'tempo':
        this.tempo(ms);
        break;
    }
    g.restore();
    // chuvisco e nome do canal logo depois de trocar
    const desde = tempo - this.trocouEm;
    if (desde < 0.35) this.chuvisco();
    if (desde < 3) {
      g.fillStyle = 'rgba(0,0,0,0.55)';
      g.fillRect(W - 210, 12, 196, 34);
      g.fillStyle = '#8ce99a';
      g.font = `800 20px ${FONTE}`;
      g.textAlign = 'right';
      g.fillText(ar.canal.nome.toUpperCase(), W - 24, 36);
      g.textAlign = 'left';
    }
    this.tex.needsUpdate = true;
  }

  // ───────────── vídeo próprio (opcional) ─────────────

  private usarVideo(ar: NoAr): boolean {
    const url = ar.midia.url!;
    if (url !== this.videoUrl) {
      this.pararVideo();
      const v = document.createElement('video');
      v.src = url;
      v.muted = true;
      v.playsInline = true;
      v.crossOrigin = 'anonymous';
      v.onerror = () => {
        // vídeo não carregou: volta para o programa desenhado
        this.pararVideo();
        this.videoUrl = url;
      };
      void v.play().catch(() => {});
      this.video = v;
      this.videoUrl = url;
      this.videoTex = new THREE.VideoTexture(v);
      this.videoTex.colorSpace = THREE.SRGBColorSpace;
      (this.tela.material as THREE.MeshBasicMaterial).map = this.videoTex;
      (this.tela.material as THREE.MeshBasicMaterial).needsUpdate = true;
    }
    const v = this.video;
    if (!v) return false;
    // tolera ±0,5 s; passou disso, corrige
    if (v.readyState >= 1 && Math.abs(v.currentTime - ar.offset) > 0.5) v.currentTime = ar.offset;
    return true;
  }

  private pararVideo(): void {
    if (!this.video) return;
    this.video.pause();
    this.video.removeAttribute('src');
    this.video.load();
    this.video = null;
    this.videoTex?.dispose();
    this.videoTex = null;
    (this.tela.material as THREE.MeshBasicMaterial).map = this.tex;
    (this.tela.material as THREE.MeshBasicMaterial).needsUpdate = true;
  }

  // ───────────── programas desenhados ─────────────

  private chuvisco(): void {
    const g = this.g;
    for (let i = 0; i < 900; i++) {
      const c = Math.floor(Math.random() * 255);
      g.fillStyle = `rgb(${c},${c},${c})`;
      g.fillRect(Math.random() * W, Math.random() * H, 4, 3);
    }
  }

  private futebol(ar: NoAr, ms: number): void {
    const g = this.g;
    const pl = placar(ar.seed, ar.offset, ar.midia.dur);
    const t = ms / 1000;
    // gramado em faixas
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? '#2f9e44' : '#37b24d';
      g.fillRect((i * W) / 8, 0, W / 8, H);
    }
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 3;
    g.strokeRect(24, 28, W - 48, H - 56);
    g.beginPath();
    g.moveTo(W / 2, 28);
    g.lineTo(W / 2, H - 28);
    g.stroke();
    g.beginPath();
    g.arc(W / 2, H / 2, 34, 0, Math.PI * 2);
    g.stroke();
    g.strokeRect(24, H / 2 - 50, 50, 100);
    g.strokeRect(W - 74, H / 2 - 50, 50, 100);
    if (pl.intervalo || pl.fim) {
      g.fillStyle = 'rgba(0,0,0,0.6)';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#fff';
      g.font = `800 34px ${FONTE}`;
      g.textAlign = 'center';
      g.fillText(pl.fim ? 'FIM DE JOGO' : 'INTERVALO', W / 2, H / 2 - 20);
      g.font = `800 30px ${FONTE}`;
      g.fillText(`${pl.jogo.casa.nome} ${pl.casa} × ${pl.fora} ${pl.jogo.fora.nome}`, W / 2, H / 2 + 24);
      g.textAlign = 'left';
    } else {
      // jogadores correndo atrás da bola (movimento determinístico pelo relógio)
      const bx = W / 2 + Math.sin(t * 0.37 + ar.seed) * 170 + Math.sin(t * 1.3) * 30;
      const by = H / 2 + Math.sin(t * 0.53 + ar.seed * 0.1) * 80 + Math.cos(t * 1.7) * 15;
      const r = mulberry32(ar.seed);
      for (let time = 0; time < 2; time++) {
        const cor = time === 0 ? pl.jogo.casa.cor : pl.jogo.fora.cor;
        for (let i = 0; i < 6; i++) {
          const fx = r() * 2 - 1;
          const fy = r() * 2 - 1;
          const ancoraX = time === 0 ? 120 + fx * 90 : W - 120 + fx * 90;
          const x = ancoraX + (bx - ancoraX) * (0.3 + r() * 0.3) + Math.sin(t * (1 + r()) + i) * 10;
          const y = H / 2 + fy * 100 + (by - H / 2) * 0.4 + Math.cos(t * (1.2 + r()) + i) * 8;
          g.fillStyle = cor;
          g.beginPath();
          g.arc(x, y, 7, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = '#111';
          g.lineWidth = 1.5;
          g.stroke();
        }
      }
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(bx, by, 4.5, 0, Math.PI * 2);
      g.fill();
    }
    // placar
    g.fillStyle = 'rgba(0,0,0,0.72)';
    g.fillRect(12, 8, 282, 38);
    g.fillStyle = pl.jogo.casa.cor;
    g.fillRect(12, 8, 8, 38);
    g.fillStyle = pl.jogo.fora.cor;
    g.fillRect(286, 8, 8, 38);
    g.fillStyle = '#fff';
    g.font = `800 24px ${FONTE}`;
    g.fillText(`${pl.jogo.casa.sigla} ${pl.casa} × ${pl.fora} ${pl.jogo.fora.sigla}`, 28, 35);
    g.fillStyle = '#ffd43b';
    g.fillText(`${pl.minuto}'`, 236, 35);
    g.fillStyle = 'rgba(0,0,0,0.6)';
    g.fillRect(0, H - 24, W, 24);
    g.fillStyle = '#fff';
    g.font = `600 15px ${FONTE}`;
    g.fillText('TAÇA DO BAIRRO · AO VIVO · Canal 7 Esporte', 12, H - 7);
    // GOOOL
    if (pl.ultimo && pl.ultimo.ha < 7 && !pl.intervalo) {
      const chave = `${ar.seed}|${pl.ultimo.minuto}|${pl.ultimo.autor}`;
      if (chave !== this.golVisto) {
        this.golVisto = chave;
        this.aoGol();
      }
      const pisca = Math.floor(ms / 250) % 2 === 0;
      g.fillStyle = pisca ? '#ffd43b' : '#ff922b';
      g.fillRect(0, H / 2 - 44, W, 88);
      g.fillStyle = '#212529';
      g.font = `800 52px ${FONTE}`;
      g.textAlign = 'center';
      g.fillText('GOOOOL!', W / 2, H / 2 + 6);
      g.font = `700 20px ${FONTE}`;
      const time = pl.ultimo.time === 0 ? pl.jogo.casa.nome : pl.jogo.fora.nome;
      g.fillText(`${pl.ultimo.autor} · ${time} · ${pl.ultimo.minuto}'`, W / 2, H / 2 + 34);
      g.textAlign = 'left';
    }
  }

  private novela(ar: NoAr, ms: number): void {
    const g = this.g;
    const t = ms / 1000;
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#f08c00');
    grd.addColorStop(1, '#862e9c');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    // janela com o farol ao fundo
    g.fillStyle = '#1b1035';
    g.fillRect(320, 40, 150, 120);
    g.fillStyle = '#f8f9fa';
    g.fillRect(392, 70, 8, 90);
    g.fillStyle = '#ffd43b';
    g.fillRect(388, 62, 16, 10);
    // dois personagens
    const fala = Math.floor(ar.offset / 5) % NOVELA.length;
    const quem = NOVELA[fala][0];
    const pessoas = [
      { x: 140, cor: '#ffc9a0', cabelo: '#7f3b08', nome: 'Dona Cida' },
      { x: 270, cor: '#c68642', cabelo: '#212529', nome: 'Raimundo' },
    ];
    for (const p of pessoas) {
      const falando = p.nome === quem;
      const y = 190 + Math.sin(t * (falando ? 6 : 1.5)) * (falando ? 3 : 1);
      g.fillStyle = p.nome === 'Dona Cida' ? '#e64980' : '#1971c2';
      g.fillRect(p.x - 40, y + 30, 80, 90);
      g.fillStyle = p.cor;
      g.beginPath();
      g.arc(p.x, y, 42, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = p.cabelo;
      g.beginPath();
      g.arc(p.x, y - 12, 44, Math.PI, 0);
      g.fill();
      g.fillStyle = '#212529';
      g.fillRect(p.x - 16, y - 2, 7, 7);
      g.fillRect(p.x + 9, y - 2, 7, 7);
      g.fillRect(p.x - 10, y + 18, 20, falando && Math.floor(ms / 160) % 2 ? 7 : 3);
    }
    // legenda
    g.fillStyle = 'rgba(0,0,0,0.65)';
    g.fillRect(0, H - 62, W, 62);
    g.fillStyle = '#ffe066';
    g.font = `800 16px ${FONTE}`;
    g.fillText(NOVELA[fala][0], 14, H - 40);
    g.fillStyle = '#fff';
    g.font = `600 17px ${FONTE}`;
    g.fillText(NOVELA[fala][1], 14, H - 16);
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.font = `800 15px ${FONTE}`;
    g.fillText(ar.midia.titulo.toUpperCase(), 14, 24);
  }

  private clipe(ar: NoAr, ms: number): void {
    const g = this.g;
    const t = ms / 1000;
    const forro = ar.midia.id.includes('forro');
    g.fillStyle = forro ? '#3b1f0b' : '#2b0a3d';
    g.fillRect(0, 0, W, H);
    const n = 24;
    for (let i = 0; i < n; i++) {
      const h = (0.25 + 0.75 * Math.abs(Math.sin(t * (2 + (i % 5)) + i * 0.7))) * 170;
      g.fillStyle = `hsl(${(i * 15 + t * 40) % 360}, 80%, 60%)`;
      g.fillRect(20 + i * 20, H - 60 - h, 14, h);
    }
    const lista = MUSICAS.filter((m) => (forro ? m.genero === 'forro' || m.genero === 'piseiro' : m.genero === 'brega' || m.genero === 'arrocha'));
    const m = lista[Math.floor(ar.offset / 30) % lista.length];
    g.fillStyle = 'rgba(0,0,0,0.6)';
    g.fillRect(0, H - 56, W, 56);
    g.fillStyle = '#fff';
    g.font = `800 22px ${FONTE}`;
    g.fillText(m.titulo, 14, H - 30);
    g.font = `600 15px ${FONTE}`;
    g.fillStyle = '#ffd8a8';
    g.fillText(m.artista, 14, H - 10);
    g.fillStyle = '#fff';
    g.font = `800 15px ${FONTE}`;
    g.fillText('FAROL MUSIC', 14, 24);
  }

  private jornal(ar: NoAr, ms: number): void {
    const g = this.g;
    const t = ms / 1000;
    g.fillStyle = '#0b3d91';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#1c7ed6';
    g.fillRect(0, 150, W, 70);
    // âncora
    g.fillStyle = '#495057';
    g.fillRect(150, 160, 120, 70);
    g.fillStyle = '#e8b796';
    g.beginPath();
    g.arc(210, 128, 36, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#343a40';
    g.beginPath();
    g.arc(210, 116, 38, Math.PI, 0);
    g.fill();
    g.fillStyle = '#212529';
    g.fillRect(196, 124, 6, 6);
    g.fillRect(218, 124, 6, 6);
    g.fillRect(203, 144, 14, Math.floor(ms / 180) % 2 ? 5 : 2);
    // bancada
    g.fillStyle = '#e9ecef';
    g.fillRect(90, 210, 240, 30);
    // quadro da notícia
    const k = Math.floor(ar.offset / 12) % MANCHETES.length;
    g.fillStyle = '#fff';
    g.fillRect(320, 40, 176, 100);
    g.fillStyle = '#c92a2a';
    g.fillRect(320, 40, 176, 22);
    g.fillStyle = '#fff';
    g.font = `800 14px ${FONTE}`;
    g.fillText('URGENTE', 328, 56);
    g.fillStyle = '#212529';
    g.font = `700 14px ${FONTE}`;
    this.quebrar(MANCHETES[k], 328, 82, 162, 17);
    // letreiro correndo
    g.fillStyle = '#ffd43b';
    g.fillRect(0, H - 30, W, 30);
    g.fillStyle = '#212529';
    g.font = `700 16px ${FONTE}`;
    const texto = MANCHETES.join('   ·   ');
    const larg = g.measureText(texto).width + 40;
    const x = W - ((t * 70) % (larg + W));
    g.fillText(texto, x, H - 9);
    g.fillStyle = '#fff';
    g.font = `800 16px ${FONTE}`;
    g.fillText(ar.midia.id === 'mesa-redonda' ? 'RESENHA DA TAÇA' : 'JORNAL DA FAROLÂNDIA', 14, 26);
  }

  private comercial(ar: NoAr): void {
    const g = this.g;
    const c = COMERCIAIS[Math.floor(ar.offset / 15) % COMERCIAIS.length];
    g.fillStyle = c.f;
    g.fillRect(0, 0, W, H);
    g.fillStyle = c.c;
    g.textAlign = 'center';
    g.font = `800 44px ${FONTE}`;
    g.fillText(c.t, W / 2, H / 2 - 6);
    g.font = `700 22px ${FONTE}`;
    g.fillText(c.s, W / 2, H / 2 + 34);
    g.font = `600 13px ${FONTE}`;
    g.fillText('(marca fictícia)', W / 2, H - 16);
    g.textAlign = 'left';
  }

  private tempo(ms: number): void {
    const g = this.g;
    g.fillStyle = '#4dabf7';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#fff';
    g.font = `800 26px ${FONTE}`;
    g.fillText('PREVISÃO DO TEMPO', 18, 38);
    const dias = ['HOJE', 'AMANHÃ', 'DEPOIS'];
    const r = mulberry32(Math.floor(ms / 86_400_000));
    dias.forEach((d, i) => {
      const x = 40 + i * 160;
      g.fillStyle = 'rgba(255,255,255,0.25)';
      g.fillRect(x - 10, 70, 140, 170);
      g.fillStyle = '#fff';
      g.font = `800 18px ${FONTE}`;
      g.fillText(d, x, 98);
      const chuva = r() < 0.3;
      g.fillStyle = chuva ? '#dee2e6' : '#ffd43b';
      g.beginPath();
      g.arc(x + 60, 145, 30, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fff';
      g.font = `800 30px ${FONTE}`;
      g.fillText(`${26 + Math.floor(r() * 6)}°`, x + 30, 220);
    });
  }

  private quebrar(texto: string, x: number, y: number, larg: number, alt: number): void {
    const g = this.g;
    let linha = '';
    for (const p of texto.split(' ')) {
      const t = linha ? `${linha} ${p}` : p;
      if (g.measureText(t).width > larg && linha) {
        g.fillText(linha, x, y);
        y += alt;
        linha = p;
      } else linha = t;
    }
    if (linha) g.fillText(linha, x, y);
  }
}

