/**
 * Embriaguez, em tom de comédia mas com consequência: o álcool passa do estômago para o
 * "teor" aos poucos (comida segura), o teor cai com o tempo, e beber demais faz vomitar,
 * apagar no chão e acordar de ressaca. Água ajuda. Tudo puro e testável; o servidor roda
 * para cada jogador (e o cliente roda sozinho quando joga offline).
 */
import { DEF_CONSUMIVEIS, type Consumivel } from './itens';

export interface Embriaguez {
  /** Álcool ainda no estômago (vai passando para o teor). */
  estomago: number;
  /** Álcool "no sangue", 0 = sóbrio, 1 = apaga. */
  teor: number;
  /** Estômago forrado, 0..1 (cai com o tempo). */
  comida: number;
  /** Ressaca, 0..1 (cai com o tempo; água ajuda). */
  ressaca: number;
  /** Segundos que ainda vai ficar apagado (0 = acordado). */
  apagado: number;
  /** Contagem até a próxima "ameaça" de vômito. */
  proxVomito: number;
}

export const EMB = {
  /** Fração do estômago absorvida por segundo, sem comida. */
  absorcao: 0.07,
  /** Comida no máximo corta a absorção nisto. */
  freioComida: 0.6,
  /** Quanto o teor cai por segundo. */
  queda: 0.0018,
  quedaComida: 0.003,
  quedaRessaca: 1 / 240,
  /** Teor em que apaga. */
  apagar: 1,
  tempoApagado: 45,
  /** Ao acordar, o teor fica no máximo nisto. */
  teorAoAcordar: 0.45,
  vomitoTeor: 0.75,
  aguaTeor: 0.04,
  aguaRessaca: 0.25,
  /** Jogaram água na cara: acorda e baixa um pouco. */
  baldeTeor: 0.1,
} as const;

export type FaseEmb = 'sobrio' | 'alegre' | 'tonto' | 'bebado' | 'trebado' | 'apagado';

export const FASES: { fase: FaseEmb; de: number; nome: string; dica: string }[] = [
  { fase: 'sobrio', de: 0, nome: 'Sóbrio', dica: '' },
  { fase: 'alegre', de: 0.15, nome: 'Alegrinho', dica: 'Só risada.' },
  { fase: 'tonto', de: 0.35, nome: 'Tonto', dica: 'O chão tá meio torto.' },
  { fase: 'bebado', de: 0.55, nome: 'Bêbado', dica: 'Bora de água e um caldinho?' },
  { fase: 'trebado', de: 0.75, nome: 'Trebado', dica: 'Tá na hora de parar. Sério.' },
];

export function novaEmbriaguez(): Embriaguez {
  return { estomago: 0, teor: 0, comida: 0, ressaca: 0, apagado: 0, proxVomito: 12 };
}

export function fase(e: Embriaguez): FaseEmb {
  if (e.apagado > 0) return 'apagado';
  let f: FaseEmb = 'sobrio';
  for (const x of FASES) if (e.teor >= x.de) f = x.fase;
  return f;
}

export function nomeFase(f: FaseEmb): string {
  return f === 'apagado' ? 'Apagado' : FASES.find((x) => x.fase === f)!.nome;
}

/** Intensidade dos efeitos visuais/andar, 0..1 (começa a aparecer no "alegre"). */
export function intensidade(e: Embriaguez): number {
  return Math.max(0, Math.min(1, (e.teor - 0.12) / 0.8));
}

/** Aplica no corpo o que foi consumido. */
export function ingerir(e: Embriaguez, item: Consumivel): void {
  const d = DEF_CONSUMIVEIS[item];
  e.estomago += d.alcool;
  e.comida = Math.min(1, e.comida + d.comida);
  if (d.agua) {
    e.teor = Math.max(0, e.teor - EMB.aguaTeor);
    e.ressaca = Math.max(0, e.ressaca - EMB.aguaRessaca);
  }
}

/** Jogaram água: se estiver apagado, acorda; senão, só dá uma refrescada. */
export function levarAgua(e: Embriaguez): boolean {
  e.teor = Math.max(0, e.teor - (e.apagado > 0 ? EMB.baldeTeor : EMB.aguaTeor));
  if (e.apagado > 0) {
    acordar(e);
    return true;
  }
  return false;
}

/** A Guarda do Bairro chegou: acorda (com a mesma ressaca do balde, sem o banho). */
export function acordarDaGuarda(e: Embriaguez): boolean {
  if (e.apagado <= 0) return false;
  acordar(e);
  return true;
}

function acordar(e: Embriaguez): void {
  e.apagado = 0;
  e.teor = Math.min(e.teor, EMB.teorAoAcordar);
  e.estomago = 0;
  e.ressaca = 1;
}

export type EventoEmb = 'vomitou' | 'apagou' | 'acordou';

/** Avança `dt` segundos. Devolve o que aconteceu (para animação e aviso). */
export function avancar(e: Embriaguez, dt: number, rng: () => number = Math.random): EventoEmb[] {
  const ev: EventoEmb[] = [];
  if (e.apagado > 0) {
    e.apagado -= dt;
    e.teor = Math.max(0, e.teor - EMB.queda * dt);
    if (e.apagado <= 0) {
      acordar(e);
      ev.push('acordou');
    }
    return ev;
  }
  // absorção
  const taxa = EMB.absorcao * (1 - EMB.freioComida * e.comida);
  const passa = Math.min(e.estomago, e.estomago * taxa * dt + 0.002 * dt);
  e.estomago -= passa;
  e.teor += passa;
  e.teor = Math.max(0, e.teor - EMB.queda * dt);
  e.comida = Math.max(0, e.comida - EMB.quedaComida * dt);
  e.ressaca = Math.max(0, e.ressaca - EMB.quedaRessaca * dt);

  // enjoo
  if (e.teor >= EMB.vomitoTeor) {
    e.proxVomito -= dt;
    if (e.proxVomito <= 0) {
      e.proxVomito = 15 + rng() * 15;
      if (rng() < 0.55 - 0.35 * e.comida) {
        // põe metade para fora: alivia, mas quem continua bebendo ainda apaga
        e.estomago *= 0.5;
        e.comida = 0;
        e.teor = Math.max(0, e.teor - 0.05);
        ev.push('vomitou');
      }
    }
  } else e.proxVomito = Math.max(e.proxVomito, 8);

  if (e.teor >= EMB.apagar) {
    e.apagado = EMB.tempoApagado;
    ev.push('apagou');
  }
  return ev;
}

/** Ressaca: corre menos e a luz incomoda. */
export function fatorCorridaRessaca(e: Embriaguez): number {
  return 1 - 0.3 * e.ressaca;
}

/** Fala enrolada no chat a partir do "tonto": repete letras, engole espaços e solta um "hic". */
export function enrolarLingua(texto: string, teor: number, rng: () => number = Math.random): string {
  const t = Math.max(0, Math.min(1, (teor - 0.35) / 0.55));
  if (t <= 0) return texto;
  let out = '';
  for (const ch of texto) {
    if (/[aeiouáéíóúãõs]/i.test(ch) && rng() < 0.25 * t) out += ch + ch;
    else if (ch === ' ' && rng() < 0.15 * t) out += '';
    else out += ch;
  }
  if (rng() < 0.6 * t) {
    const palavras = out.split(' ');
    palavras.splice(Math.floor(rng() * (palavras.length + 1)), 0, '*hic*');
    out = palavras.join(' ');
  }
  return out.slice(0, 160);
}

/** Valida um estado vindo do banco. */
export function validarEmbriaguez(x: unknown): Embriaguez {
  const e = novaEmbriaguez();
  if (!x || typeof x !== 'object') return e;
  const o = x as Record<string, unknown>;
  const n = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : 0);
  e.estomago = n(o.estomago, 3);
  e.teor = n(o.teor, 1.2);
  e.comida = n(o.comida, 1);
  e.ressaca = n(o.ressaca, 1);
  e.apagado = n(o.apagado, EMB.tempoApagado);
  return e;
}
