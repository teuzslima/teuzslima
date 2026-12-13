import * as THREE from 'three';
import { compasso, freq, type Musica, type Nota } from '@boteco/shared';
import { contextoAudio } from './Sfx';

/** Quanto tempo à frente as notas são agendadas (s). */
const ANTECEDENCIA = 0.35;

/**
 * Toca a música da jukebox por síntese (Web Audio), saindo da caixa da jukebox (som espacial).
 * Todo mundo toca a mesma música a partir do mesmo segundo: a posição vem do relógio do servidor.
 */
export class JukeboxSom {
  private saida: GainNode | null = null;
  private panner: PannerNode | null = null;
  private ruido: AudioBuffer | null = null;
  private atual: { id: string; inicio: number } | null = null;
  /** Até que batida já foi agendada. */
  private agendado = 0;
  volume = 0.55;
  mudo = false;

  constructor(private pos: THREE.Vector3) {}

  private montar(c: AudioContext): void {
    if (this.saida) return;
    this.panner = c.createPanner();
    this.panner.panningModel = 'HRTF';
    this.panner.distanceModel = 'inverse';
    this.panner.refDistance = 2.5;
    this.panner.rolloffFactor = 1.4;
    this.panner.maxDistance = 60;
    this.panner.positionX.value = this.pos.x;
    this.panner.positionY.value = this.pos.y;
    this.panner.positionZ.value = this.pos.z;
    this.saida = c.createGain();
    this.saida.gain.value = this.volume;
    // um passa-baixa suave tira o "digital" das ondas quadradas
    const filtro = c.createBiquadFilter();
    filtro.type = 'lowpass';
    filtro.frequency.value = 5200;
    this.saida.connect(filtro).connect(this.panner).connect(c.destination);
    const b = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.ruido = b;
  }

  /**
   * Por quadro. `musica`/`inicio` (ms do servidor): o que deve tocar; `agora`: ms do servidor.
   * `ouvido`: câmera (posição e orientação do ouvinte).
   */
  update(musica: Musica | null, inicio: number, agora: number, ouvido: THREE.Camera): void {
    const c = contextoAudio();
    if (!c || c.state !== 'running') return;
    this.montar(c);
    const L = c.listener;
    const p = ouvido.position;
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(ouvido.quaternion);
    const u = new THREE.Vector3(0, 1, 0).applyQuaternion(ouvido.quaternion);
    if (L.positionX) {
      L.positionX.value = p.x;
      L.positionY.value = p.y;
      L.positionZ.value = p.z;
      L.forwardX.value = f.x;
      L.forwardY.value = f.y;
      L.forwardZ.value = f.z;
      L.upX.value = u.x;
      L.upY.value = u.y;
      L.upZ.value = u.z;
    }
    this.saida!.gain.setTargetAtTime(this.mudo ? 0 : this.volume, c.currentTime, 0.1);

    if (!musica) {
      this.atual = null;
      return;
    }
    const seg = (agora - inicio) / 1000;
    if (seg < 0 || seg > musica.dur) return;
    const bps = musica.bpm / 60;
    const batidaAgora = seg * bps;
    if (!this.atual || this.atual.id !== musica.id || this.atual.inicio !== inicio || this.agendado < batidaAgora - 2) {
      // trocou de música (ou ficou muito para trás): começa do ponto de agora
      this.atual = { id: musica.id, inicio };
      this.agendado = batidaAgora;
    }
    const ate = Math.min(musica.dur * bps, batidaAgora + ANTECEDENCIA * bps);
    if (this.agendado >= ate) return;
    const k0 = Math.floor(this.agendado / 4);
    const k1 = Math.floor(ate / 4);
    for (let k = k0; k <= k1; k++) {
      for (const n of compasso(musica, k)) {
        if (n.t < this.agendado || n.t >= ate) continue;
        const quando = c.currentTime + (n.t - batidaAgora) / bps;
        if (quando < c.currentTime - 0.01) continue;
        this.nota(c, n, Math.max(c.currentTime, quando), n.d / bps, musica);
      }
    }
    this.agendado = ate;
  }

  private nota(c: AudioContext, n: Nota, t: number, dur: number, m: Musica): void {
    const out = this.saida!;
    const env = (pico: number, d: number, ataque = 0.005) => {
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(pico, t + ataque);
      g.gain.exponentialRampToValueAtTime(0.0008, t + d);
      g.connect(out);
      return g;
    };
    const osc = (tipo: OscillatorType, f: number, d: number, g: AudioNode, f1?: number) => {
      const o = c.createOscillator();
      o.type = tipo;
      o.frequency.setValueAtTime(f, t);
      if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + d);
      o.connect(g);
      o.start(t);
      o.stop(t + d + 0.05);
      return o;
    };
    const ruido = (tipoF: BiquadFilterType, fq: number, d: number, vol: number) => {
      const s = c.createBufferSource();
      s.buffer = this.ruido;
      const fl = c.createBiquadFilter();
      fl.type = tipoF;
      fl.frequency.value = fq;
      s.connect(fl).connect(env(vol, d, 0.002));
      s.start(t);
      s.stop(t + d + 0.05);
    };
    const v = n.vel;
    switch (n.v) {
      case 'bumbo':
        osc('sine', 120, 0.25, env(0.9 * v, 0.28, 0.002), 45);
        break;
      case 'caixa':
        ruido('bandpass', 1800, 0.14, 0.35 * v);
        osc('triangle', 220, 0.08, env(0.15 * v, 0.1), 160);
        break;
      case 'chimbal':
        ruido('highpass', 7000, 0.05, 0.18 * v);
        break;
      case 'triangulo':
        osc('sine', 4200, 0.25, env(0.07 * v, 0.3, 0.001));
        osc('sine', 6100, 0.2, env(0.035 * v, 0.22, 0.001));
        break;
      case 'baixo':
        osc('triangle', freq(n.n), dur, env(0.45 * v, dur + 0.05, 0.01));
        break;
      case 'acorde': {
        const tipo: OscillatorType = m.genero === 'arrocha' || m.genero === 'brega' ? 'triangle' : 'square';
        osc(tipo, freq(n.n), dur, env((tipo === 'square' ? 0.035 : 0.07) * v, dur + 0.08, 0.01));
        break;
      }
      case 'mel': {
        // "sanfona" no forró (duas ondas levemente desafinadas), teclado nos outros
        const g = env(0.16 * v, dur + 0.1, 0.02);
        if (m.genero === 'forro') {
          osc('sawtooth', freq(n.n), dur, g).detune.value = -8;
          osc('square', freq(n.n), dur, g).detune.value = 8;
        } else if (m.genero === 'piseiro') osc('square', freq(n.n), dur, g);
        else osc('triangle', freq(n.n), dur, g);
        break;
      }
    }
  }
}
