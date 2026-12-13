/**
 * Efeitos sonoros sintetizados (Web Audio), para o M1 não depender de arquivos.
 * No M7 isso vira Howler.js com arquivos em /assets/audio.
 */
type Som = 'vidro' | 'pancada' | 'pulo' | 'empurrao' | 'tropeco' | 'isqueiro' | 'tragada' | 'baforada' | 'tosse' | 'acerto' | 'erro' | 'enrolando' | 'timtim' | 'mensagem' | 'gole' | 'mastigar' | 'vomito' | 'agua' | 'ronco' | 'caixa' | 'soluco' | 'tacada' | 'bola' | 'tabela' | 'cacapa' | 'gol' | 'radio' | 'apito';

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

/** Contexto de áudio compartilhado (a jukebox usa o mesmo). */
export function contextoAudio(): AudioContext | null {
  return ac();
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

function filtrado(c: AudioContext, tipo: BiquadFilterType, freq: number, dur: number, vol: number) {
  const n = ruido(c, dur);
  const f = c.createBiquadFilter();
  f.type = tipo;
  f.frequency.value = freq;
  n.connect(f).connect(env(c, vol, dur));
  n.start();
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
    case 'isqueiro': {
      tom(c, 'square', 2400, 1800, 0.03, 0.15 * vol);
      setTimeout(() => filtrado(c, 'lowpass', 1200, 0.35, 0.3 * vol), 60);
      break;
    }
    case 'tragada':
      filtrado(c, 'bandpass', 900, 0.8, 0.12 * vol);
      break;
    case 'baforada':
      filtrado(c, 'lowpass', 700, 1.1, 0.25 * vol);
      break;
    case 'tosse':
      for (let i = 0; i < 3; i++)
        setTimeout(() => {
          filtrado(c, 'bandpass', 500 + Math.random() * 300, 0.18, 0.6 * vol);
          tom(c, 'sawtooth', 180, 120, 0.12, 0.1 * vol);
        }, i * 230);
      break;
    case 'acerto':
      tom(c, 'triangle', 660, 660, 0.12, 0.25 * vol);
      setTimeout(() => tom(c, 'triangle', 990, 990, 0.2, 0.25 * vol), 110);
      break;
    case 'erro':
      tom(c, 'square', 300, 140, 0.4, 0.12 * vol);
      break;
    case 'enrolando':
      filtrado(c, 'highpass', 2500, 0.06, 0.15 * vol);
      break;
    case 'timtim':
      // duas garrafas batendo: dois "plins" agudos e um chiadinho de vidro
      tom(c, 'sine', 2600, 2500, 0.35, 0.22 * vol);
      tom(c, 'sine', 3900, 3800, 0.25, 0.1 * vol);
      filtrado(c, 'highpass', 5000, 0.05, 0.12 * vol);
      setTimeout(() => tom(c, 'sine', 2800, 2700, 0.3, 0.16 * vol), 90);
      break;
    case 'mensagem':
      tom(c, 'sine', 880, 1100, 0.08, 0.08 * vol);
      break;
    case 'gole':
      for (let i = 0; i < 3; i++) setTimeout(() => tom(c, 'sine', 320, 180, 0.09, 0.22 * vol), i * 260);
      break;
    case 'mastigar':
      for (let i = 0; i < 4; i++) setTimeout(() => filtrado(c, 'bandpass', 1400 + Math.random() * 600, 0.07, 0.25 * vol), i * 180);
      break;
    case 'vomito':
      // "blérgh": ruído grave subindo e descendo (cômico, sem nojeira)
      tom(c, 'sawtooth', 160, 70, 0.6, 0.16 * vol);
      filtrado(c, 'lowpass', 500, 0.7, 0.45 * vol);
      break;
    case 'agua':
      filtrado(c, 'highpass', 1500, 0.5, 0.5 * vol);
      setTimeout(() => filtrado(c, 'bandpass', 800, 0.3, 0.3 * vol), 120);
      break;
    case 'ronco':
      filtrado(c, 'lowpass', 300, 0.9, 0.3 * vol);
      tom(c, 'sawtooth', 70, 60, 0.9, 0.05 * vol);
      break;
    case 'caixa':
      tom(c, 'sine', 1800, 1800, 0.12, 0.18 * vol);
      setTimeout(() => tom(c, 'sine', 2400, 2400, 0.25, 0.18 * vol), 90);
      break;
    case 'soluco':
      tom(c, 'square', 420, 900, 0.07, 0.1 * vol);
      break;
    // M4: sinuca e TV
    case 'tacada':
      tom(c, 'triangle', 900, 500, 0.05, 0.35 * vol);
      filtrado(c, 'bandpass', 2000, 0.04, 0.25 * vol);
      break;
    case 'bola':
      // "toc" seco de marfim
      tom(c, 'sine', 3200, 2600, 0.035, 0.5 * vol);
      tom(c, 'triangle', 1500, 1300, 0.05, 0.25 * vol);
      break;
    case 'tabela':
      tom(c, 'sine', 180, 120, 0.12, 0.35 * vol);
      break;
    case 'cacapa':
      tom(c, 'sine', 500, 220, 0.18, 0.35 * vol);
      setTimeout(() => filtrado(c, 'lowpass', 400, 0.35, 0.3 * vol), 120);
      break;
    // M5: chiado do rádio da guarda e o "piu" do apito de brincadeira
    case 'radio':
      filtrado(c, 'bandpass', 2200, 0.35, 0.3 * vol);
      tom(c, 'square', 1400, 1400, 0.06, 0.06 * vol);
      setTimeout(() => filtrado(c, 'bandpass', 1800, 0.25, 0.2 * vol), 380);
      break;
    case 'apito':
      tom(c, 'sine', 2600, 2900, 0.18, 0.2 * vol);
      break;
    case 'gol':
      // torcida ao longe
      filtrado(c, 'bandpass', 900, 2.2, 0.35 * vol);
      filtrado(c, 'bandpass', 1600, 1.6, 0.2 * vol);
      break;
  }
}
