/**
 * Efeitos sonoros sintetizados (Web Audio), para o M1 não depender de arquivos.
 * No M7 isso vira Howler.js com arquivos em /assets/audio.
 */
type Som = 'vidro' | 'pancada' | 'pulo' | 'empurrao' | 'tropeco';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function ac(): AudioContext | null {
  if (!ctx) {
    try {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function ruido(c: AudioContext, dur: number): AudioBufferSourceNode {
  const b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource();
  s.buffer = b;
  return s;
}

function env(c: AudioContext, pico: number, dur: number): GainNode {
  const g = c.createGain();
  const t = c.currentTime;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(pico, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  g.connect(master!);
  return g;
}

function tom(c: AudioContext, tipo: OscillatorType, f0: number, f1: number, dur: number, vol: number) {
  const o = c.createOscillator();
  o.type = tipo;
  o.frequency.setValueAtTime(f0, c.currentTime);
  o.frequency.exponentialRampToValueAtTime(f1, c.currentTime + dur);
  o.connect(env(c, vol, dur));
  o.start();
  o.stop(c.currentTime + dur);
}

/** Toca um som. `vol` 0..1 (ex.: atenuado pela distância). */
export function tocar(som: Som, vol = 1): void {
  if (vol < 0.03) return;
  const c = ac();
  if (!c || !master) return;
  switch (som) {
    case 'vidro': {
      const n = ruido(c, 0.35);
      const f = c.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 3500;
      n.connect(f).connect(env(c, 0.7 * vol, 0.35));
      n.start();
      for (let i = 0; i < 4; i++) setTimeout(() => tom(c, 'sine', 2500 + Math.random() * 3000, 1800, 0.12, 0.12 * vol), i * 35);
      break;
    }
    case 'pancada': {
      tom(c, 'sine', 140, 45, 0.25, 0.8 * vol);
      const n = ruido(c, 0.12);
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 600;
      n.connect(f).connect(env(c, 0.4 * vol, 0.12));
      n.start();
      break;
    }
    case 'pulo':
      tom(c, 'square', 300, 620, 0.12, 0.08 * vol);
      break;
    case 'empurrao':
      tom(c, 'triangle', 220, 110, 0.15, 0.3 * vol);
      break;
    case 'tropeco':
      tom(c, 'sawtooth', 500, 120, 0.35, 0.12 * vol);
      break;
  }
}
