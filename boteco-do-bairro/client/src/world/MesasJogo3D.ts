import * as THREE from 'three';
import {
  MOTORES,
  aparenciaAleatoria,
  mulberry32,
  nomeCarta,
  naipeDe,
  VALORES,
  valorDe,
  type InfoMesaJogo,
  type MesaJogoDef,
  type VisaoDamas,
  type VisaoDomino,
  type VisaoTruco,
} from '@boteco/shared';
import { mat, caixa } from '../assets/AssetRegistry';
import { Character } from '../entities/Character';
import { novaPose, poseAnimada, type ParamsPose } from '../entities/pose';
import { cadeiraPlastico } from './modelos';
import type { Physics } from '../physics/Physics';

/** Altura dos pés do boneco sentado (acima do chão da mesa). */
export const ALTURA_SENTADO = 0.4;
const PX = 1024;

interface Bot {
  char: Character;
  pr: ParamsPose;
  pose: ReturnType<typeof novaPose>;
  nome: string;
  gesto: number;
}

/** Hash simples de texto (aparência dos fregueses sai sempre igual pelo nome). */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Uma mesa de jogo no mundo: tampo com o jogo desenhado (canvas), cadeiras/bancos,
 * e os fregueses (bots) sentados nos lugares que não têm gente.
 */
export class MesaJogo3D {
  readonly grupo = new THREE.Group();
  private canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  /** Tamanho do tampo (m) coberto pelo canvas. */
  private tam: number;
  private bots = new Map<number, Bot>();
  private ultimoDesenho = '';
  private t = 0;

  constructor(
    readonly def: MesaJogoDef,
    private scene: THREE.Scene,
    fisica: Physics,
  ) {
    this.canvas.width = this.canvas.height = PX;
    this.ctx = this.canvas.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 8;
    this.tam = def.tipo === 'damas' ? 0.86 : 1.12;
    this.grupo.position.set(def.x, def.y, def.z);
    this.grupo.name = `mesa_jogo_${def.id}`;
    this.montar();
    scene.add(this.grupo);
    const meia = this.tam / 2;
    fisica.addStaticBox(def.x, def.y + def.alturaTampo / 2, def.z, meia, def.alturaTampo / 2, meia);
    this.desenhar(null, null, null);
  }

  private montar(): void {
    const g = this.grupo;
    const def = this.def;
    const h = def.alturaTampo;
    const s = this.tam;
    const tampo = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.75 }));
    tampo.rotation.x = -Math.PI / 2;
    tampo.position.y = h + 0.003;
    tampo.receiveShadow = true;
    tampo.name = 'tampo';
    if (def.tipo === 'truco') {
      // mesa de madeira do bar com toalha xadrez (o xadrez vai no canvas)
      const madeira = mat('#6b4226', { rough: 0.7 });
      g.add(caixa(s + 0.04, 0.05, s + 0.04, madeira, 0, h - 0.025, 0));
      // barrado da toalha caindo pelos lados
      const barra = mat('#c9302c', { rough: 0.9 });
      for (const [w, d, x, z] of [
        [s + 0.06, 0.012, 0, s / 2 + 0.03],
        [s + 0.06, 0.012, 0, -s / 2 - 0.03],
        [0.012, s + 0.06, s / 2 + 0.03, 0],
        [0.012, s + 0.06, -s / 2 - 0.03, 0],
      ] as const)
        g.add(caixa(w, 0.14, d, barra, x, h - 0.06, z));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(caixa(0.06, h - 0.05, 0.06, madeira, sx * (s / 2 - 0.06), (h - 0.05) / 2, sz * (s / 2 - 0.06)));
    } else if (def.tipo === 'domino') {
      // mesa de plástico amarela, grandona, de praça
      const am = mat('#f2b705', { rough: 0.32 });
      g.add(caixa(s, 0.04, s, am, 0, h - 0.02, 0));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const p = caixa(0.075, h - 0.04, 0.075, am, sx * (s / 2 - 0.07), (h - 0.04) / 2, sz * (s / 2 - 0.07));
        p.rotation.z = sx * 0.05;
        g.add(p);
      }
    } else {
      // mesa de concreto da praça com tabuleiro pintado, banquinhos de concreto
      const conc = mat('#b9b2a5', { rough: 0.95 });
      g.add(caixa(s, 0.07, s, conc, 0, h - 0.035, 0));
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, h - 0.07, 14), conc).translateY((h - 0.07) / 2));
    }
    // cadeiras / bancos
    for (const l of def.lugares) {
      let c: THREE.Object3D;
      if (def.tipo === 'damas') {
        const conc = mat('#aaa395', { rough: 0.95 });
        c = new THREE.Group();
        const pe = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.4, 12), conc);
        pe.position.y = 0.2;
        const ass = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 16), conc);
        ass.position.y = 0.43;
        for (const m of [pe, ass]) {
          m.castShadow = m.receiveShadow = true;
          c.add(m);
        }
      } else c = cadeiraPlastico();
      c.position.set(l.x - def.x, 0, l.z - def.z);
      c.rotation.y = l.yaw;
      // a cadeira fica um tiquinho atrás de onde o boneco senta
      c.translateZ(-0.06);
      g.add(c);
    }
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.name !== 'tampo') o.castShadow = true;
    });
    g.add(tampo);
  }

  /** Bots sentados conforme a mesa (some quem levantou, aparece quem sentou). */
  atualizarFregueses(info: InfoMesaJogo | null): void {
    const lug = info?.lugares ?? [];
    for (const [k, b] of this.bots)
      if (!lug[k]?.bot || lug[k].nome !== b.nome) {
        this.scene.remove(b.char.grupo);
        this.bots.delete(k);
      }
    lug.forEach((l, k) => {
      if (!l.bot || this.bots.has(k)) return;
      const char = new Character(aparenciaAleatoria(mulberry32(hash(l.nome))));
      const s = this.def.lugares[k];
      char.grupo.position.set(s.x, this.def.y + ALTURA_SENTADO, s.z);
      char.grupo.rotation.set(0, s.yaw, 0);
      this.scene.add(char.grupo);
      this.bots.set(k, {
        char,
        nome: l.nome,
        gesto: 0,
        pose: novaPose(),
        pr: { fase: 0, andar: 0, correr: 0, noAr: false, emote: 'sentar', t: Math.random() * 10, empurrao: 0, balanco: 0, enrolar: 0.55 },
      });
    });
  }

  /** Topo da cabeça de um bot (etiqueta de nome), ou null. */
  topoBot(k: number, out: THREE.Vector3): THREE.Vector3 | null {
    const b = this.bots.get(k);
    if (!b) return null;
    return out.copy(b.char.grupo.position).add(new THREE.Vector3(0, 1.62, 0));
  }

  nomeBot(k: number): string | null {
    return this.bots.get(k)?.nome ?? null;
  }

  /** Um freguês jogou: gesto rápido de braço. */
  gesto(k: number): void {
    const b = this.bots.get(k);
    if (b) b.gesto = 0.5;
  }

  update(dt: number, vez: number | null): void {
    this.t += dt;
    for (const [k, b] of this.bots) {
      b.pr.t += dt;
      b.gesto = Math.max(0, b.gesto - dt);
      b.pr.empurrao = b.gesto > 0 ? Math.sin((b.gesto / 0.5) * Math.PI) * 0.6 : 0;
      // pensando na vez: balança a cabeça
      b.pr.balanco = vez === k ? Math.sin(b.pr.t * 2.2) * 0.08 : Math.sin(b.pr.t * 1.1) * 0.03;
      b.char.aplicarPose(poseAnimada(b.pr, b.pose), dt);
    }
  }

  destruir(): void {
    for (const b of this.bots.values()) this.scene.remove(b.char.grupo);
    this.bots.clear();
  }

  // ───────────────────────────── desenho do tampo ─────────────────────────────

  /** Redesenha o tampo (só se mudou). `meu` = meu lugar (minha mão não vai na mesa, vai na tela). */
  desenhar(pub: unknown, info: InfoMesaJogo | null, meu: number | null): void {
    const chave = JSON.stringify([pub, info?.estado, info?.resultado, meu]);
    if (chave === this.ultimoDesenho) return;
    this.ultimoDesenho = chave;
    const c = this.ctx;
    c.save();
    c.clearRect(0, 0, PX, PX);
    if (this.def.tipo === 'truco') this.desenharTruco(pub as VisaoTruco | null, meu);
    else if (this.def.tipo === 'domino') this.desenharDomino(pub as VisaoDomino | null, meu);
    else this.desenharDamas(pub as VisaoDamas | null);
    c.restore();
    this.tex.needsUpdate = true;
  }

  /** Desenha em volta do centro virado para o lugar k (o lugar k vê "de pé"). */
  private noLugar(k: number, fn: () => void): void {
    const n = this.def.lugares.length;
    const a = n === 2 ? k * Math.PI : (k * Math.PI) / 2;
    const c = this.ctx;
    c.save();
    c.translate(PX / 2, PX / 2);
    c.rotate(-a);
    fn();
    c.restore();
  }

  private desenharTruco(v: VisaoTruco | null, meu: number | null): void {
    const c = this.ctx;
    // toalha xadrez vermelha e branca (vichy)
    c.fillStyle = '#f4efe6';
    c.fillRect(0, 0, PX, PX);
    const q = PX / 16;
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 16; j++) {
        const a = (i % 2) + (j % 2);
        if (!a) continue;
        c.fillStyle = a === 2 ? 'rgba(196,40,40,0.85)' : 'rgba(196,40,40,0.42)';
        c.fillRect(i * q, j * q, q, q);
      }
    const vin = c.createRadialGradient(PX / 2, PX / 2, PX * 0.2, PX / 2, PX / 2, PX * 0.75);
    vin.addColorStop(0, 'rgba(0,0,0,0)');
    vin.addColorStop(1, 'rgba(40,10,0,0.35)');
    c.fillStyle = vin;
    c.fillRect(0, 0, PX, PX);
    // manchas de copo (é boteco)
    c.strokeStyle = 'rgba(120,60,20,0.25)';
    c.lineWidth = 6;
    for (const [x, y] of [
      [170, 200],
      [840, 790],
    ]) {
      c.beginPath();
      c.arc(x, y, 46, 0.3, 5.6);
      c.stroke();
    }
    if (!v) return this.legenda('TRUCO', 'Sente (G) e chame os fregueses');
    // monte + vira no meio
    c.save();
    c.translate(PX / 2, PX / 2);
    c.rotate(0.5);
    this.carta(v.vira, -40, 0, 1);
    c.restore();
    c.save();
    c.translate(PX / 2, PX / 2);
    for (let i = 0; i < 4; i++) this.carta(-1, 40 - i * 2, -8 - i * 2, 1);
    c.restore();
    // vazas ganhas: montinhos do lado de quem fez
    v.vazas.forEach((vz, i) => {
      if (vz.time < 0) return;
      const melhor = vz.jogadas[0]?.lugar ?? 0;
      const k = vz.jogadas.find((j) => j.lugar % 2 === vz.time)?.lugar ?? melhor;
      this.noLugar(k, () => {
        for (let n = 0; n < 4; n++) this.carta(-1, 300 + i * 10 + n, 240 - n * 2, 0.7, 1.2);
      });
    });
    // cartas na mesa (vaza em andamento)
    for (const j of v.mesa)
      this.noLugar(j.lugar, () => {
        const r = mulberry32(j.carta * 7 + j.lugar + 3);
        this.carta(j.coberta ? -1 : j.carta, (r() - 0.5) * 40, 215 + (r() - 0.5) * 20, 1.1, (r() - 0.5) * 0.3);
      });
    // a mão dos outros, virada para baixo
    v.maos.forEach((m, k) => {
      if (k === meu) return;
      const n = typeof m === 'number' ? m : m.length;
      this.noLugar(k, () => {
        for (let i = 0; i < n; i++) this.carta(-1, (i - (n - 1) / 2) * 62, 420, 0.8, (i - (n - 1) / 2) * 0.18);
      });
    });
  }

  /** Carta (−1 = verso) centrada em (x,y) no sistema atual. */
  private carta(carta: number, x: number, y: number, esc = 1, rot = 0): void {
    const c = this.ctx;
    esc *= 1.25;
    const w = 78 * esc;
    const h = 112 * esc;
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.shadowColor = 'rgba(0,0,0,0.35)';
    c.shadowBlur = 6 * esc;
    c.shadowOffsetY = 3 * esc;
    c.fillStyle = carta < 0 ? '#1f4e9c' : '#fffdf6';
    roundRect(c, -w / 2, -h / 2, w, h, 8 * esc);
    c.fill();
    c.shadowColor = 'transparent';
    if (carta < 0) {
      c.strokeStyle = '#f4efe6';
      c.lineWidth = 3 * esc;
      roundRect(c, -w / 2 + 6 * esc, -h / 2 + 6 * esc, w - 12 * esc, h - 12 * esc, 5 * esc);
      c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.25)';
      for (let i = -3; i <= 3; i++) for (let j = -4; j <= 4; j++) if ((i + j) % 2 === 0) c.fillRect(i * 9 * esc - 2 * esc, j * 10 * esc - 2 * esc, 4 * esc, 4 * esc);
    } else {
      const vermelho = naipeDe(carta) === 0 || naipeDe(carta) === 2;
      c.fillStyle = vermelho ? '#c62828' : '#1b1b1b';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `bold ${26 * esc}px Georgia, serif`;
      c.fillText(VALORES[valorDe(carta)], -w / 2 + 15 * esc, -h / 2 + 18 * esc);
      c.font = `${20 * esc}px serif`;
      c.fillText(nomeCarta(carta).slice(-1), -w / 2 + 15 * esc, -h / 2 + 40 * esc);
      c.font = `${48 * esc}px serif`;
      c.fillText(nomeCarta(carta).slice(-1), 4 * esc, 12 * esc);
    }
    c.restore();
  }

  private desenharDomino(v: VisaoDomino | null, meu: number | null): void {
    const c = this.ctx;
    c.fillStyle = '#f2b705';
    c.fillRect(0, 0, PX, PX);
    // plástico com frisos e logo apagado
    c.strokeStyle = 'rgba(160,100,0,0.25)';
    c.lineWidth = 8;
    c.strokeRect(24, 24, PX - 48, PX - 48);
    const vin = c.createRadialGradient(PX / 2, PX / 2, PX * 0.25, PX / 2, PX / 2, PX * 0.75);
    vin.addColorStop(0, 'rgba(255,255,255,0.08)');
    vin.addColorStop(1, 'rgba(120,60,0,0.25)');
    c.fillStyle = vin;
    c.fillRect(0, 0, PX, PX);
    if (!v) return this.legenda('DOMINÓ', 'Sente (G) e chame os fregueses');
    // a fila: braço direito a partir da primeira pedra, braço esquerdo ao contrário (cobrinha)
    const L = 88;
    const ALT = 44;
    const LIM = 410;
    const desenharBraco = (pedras: [number, number][], dir: 1 | -1, pulaPrimeira: boolean) => {
      let borda = 0;
      let y = 0;
      let sentido = dir;
      pedras.forEach((p, i) => {
        const dupla = p[0] === p[1];
        const comp = dupla ? ALT : L;
        let cx: number;
        if (i === 0) cx = 0;
        else {
          cx = borda + sentido * (4 + comp / 2);
          if (Math.abs(cx) + comp / 2 > LIM) {
            // vira a fila: desce (ou sobe) uma linha e volta no sentido contrário
            y += dir * 120;
            sentido = -sentido as 1 | -1;
            cx = borda + sentido * (comp / 2);
          }
        }
        borda = cx + sentido * (comp / 2);
        if (i === 0 && pulaPrimeira) return;
        // quem encaixa na pedra anterior fica do lado dela
        const [a, b] = sentido === 1 ? p : [p[1], p[0]];
        this.pedra(PX / 2 + cx, PX / 2 + y, [a, b], dupla);
      });
    };
    const linha = v.linha;
    const k = v.nEsq ?? 0;
    if (linha.length) {
      desenharBraco(linha.slice(k), 1, false);
      // braço esquerdo: da primeira para a ponta esquerda, cada pedra virada para encaixar
      const esq = linha.slice(0, k).reverse().map((p) => [p[1], p[0]] as [number, number]);
      if (esq.length) desenharBraco([linha[k], ...esq], -1, true);
    }
    // pedras na mão dos outros, em pé (de costas)
    v.maos.forEach((m, kk) => {
      if (kk === meu) return;
      const n = typeof m === 'number' ? m : m.length;
      this.noLugar(kk, () => {
        for (let i = 0; i < n; i++) {
          c.fillStyle = '#fbf8ef';
          c.shadowColor = 'rgba(0,0,0,0.35)';
          c.shadowBlur = 5;
          roundRect(c, (i - (n - 1) / 2) * 38 - 16, 420, 32, 22, 5);
          c.fill();
          c.shadowColor = 'transparent';
        }
      });
    });
  }

  /** Pedra de dominó centrada em (x,y). `de pé` (dupla) fica atravessada. */
  private pedra(x: number, y: number, p: [number, number], dupla: boolean): void {
    const c = this.ctx;
    const L = 88;
    const A = 44;
    c.save();
    c.translate(x, y);
    if (dupla) c.rotate(Math.PI / 2);
    c.shadowColor = 'rgba(0,0,0,0.4)';
    c.shadowBlur = 5;
    c.shadowOffsetY = 2;
    c.fillStyle = '#fbf8ef';
    roundRect(c, -L / 2, -A / 2, L, A, 6);
    c.fill();
    c.shadowColor = 'transparent';
    c.strokeStyle = '#333';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, -A / 2 + 4);
    c.lineTo(0, A / 2 - 4);
    c.stroke();
    c.fillStyle = '#1b1b1b';
    pontos(c, -L / 4, 0, p[0], A * 0.36);
    pontos(c, L / 4, 0, p[1], A * 0.36);
    c.restore();
  }

  private desenharDamas(v: VisaoDamas | null): void {
    const c = this.ctx;
    // concreto
    c.fillStyle = '#bdb6a8';
    c.fillRect(0, 0, PX, PX);
    const r = mulberry32(42);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.07)';
      c.fillRect(r() * PX, r() * PX, 3 + r() * 5, 3 + r() * 5);
    }
    // tabuleiro pintado (a tinta gasta nos cantos)
    const B = 720;
    const o = (PX - B) / 2;
    const q = B / 8;
    c.fillStyle = '#efe6cf';
    c.fillRect(o - 14, o - 14, B + 28, B + 28);
    for (let l = 0; l < 8; l++)
      for (let col = 0; col < 8; col++) {
        c.fillStyle = (l + col) % 2 ? '#2f5d3a' : '#efe6cf';
        c.fillRect(o + col * q, o + l * q, q, q);
      }
    c.fillStyle = 'rgba(189,182,168,0.35)';
    for (let i = 0; i < 60; i++) c.fillRect(o + r() * B, o + r() * B, 4 + r() * 16, 2 + r() * 6);
    if (!v) return;
    if (v.ultimo)
      for (const s of v.ultimo) {
        c.fillStyle = 'rgba(255,214,0,0.45)';
        c.fillRect(o + (s % 8) * q, o + Math.floor(s / 8) * q, q, q);
      }
    v.tab.forEach((p, i) => {
      if (!p) return;
      const x = o + (i % 8) * q + q / 2;
      const y = o + Math.floor(i / 8) * q + q / 2;
      const branca = p > 0;
      c.save();
      c.shadowColor = 'rgba(0,0,0,0.45)';
      c.shadowBlur = 8;
      c.shadowOffsetY = 4;
      c.fillStyle = branca ? '#f3ead2' : '#3a1d14';
      c.beginPath();
      c.arc(x, y, q * 0.38, 0, Math.PI * 2);
      c.fill();
      c.restore();
      c.strokeStyle = branca ? '#c8b98f' : '#1c0c07';
      c.lineWidth = 4;
      c.beginPath();
      c.arc(x, y, q * 0.26, 0, Math.PI * 2);
      c.stroke();
      if (Math.abs(p) === 2) {
        c.fillStyle = '#e0a800';
        c.font = `bold ${q * 0.4}px serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('♛', x, y + 2);
      }
    });
  }

  private legenda(titulo: string, sub: string): void {
    const c = this.ctx;
    c.fillStyle = 'rgba(0,0,0,0.55)';
    c.textAlign = 'center';
    c.font = 'bold 84px Georgia, serif';
    c.fillText(titulo, PX / 2, PX / 2);
    c.font = '34px sans-serif';
    c.fillText(sub, PX / 2, PX / 2 + 60);
  }
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** Pontinhos de um lado da pedra (0..6). */
function pontos(c: CanvasRenderingContext2D, cx: number, cy: number, n: number, d: number): void {
  const pos: Record<number, [number, number][]> = {
    0: [],
    1: [[0, 0]],
    2: [
      [-1, -1],
      [1, 1],
    ],
    3: [
      [-1, -1],
      [0, 0],
      [1, 1],
    ],
    4: [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ],
    5: [
      [-1, -1],
      [1, -1],
      [0, 0],
      [-1, 1],
      [1, 1],
    ],
    6: [
      [-1, -1],
      [1, -1],
      [-1, 0],
      [1, 0],
      [-1, 1],
      [1, 1],
    ],
  };
  for (const [x, y] of pos[n] ?? []) {
    c.beginPath();
    c.arc(cx + x * d * 0.62, cy + y * d * 0.62, d * 0.2, 0, Math.PI * 2);
    c.fill();
  }
}

export const nomeJogo = (tipo: keyof typeof MOTORES): string => MOTORES[tipo].nome;
