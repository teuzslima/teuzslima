/**
 * Fumo: cigarro de maço, tabaco e seda para enrolar. Regras puras e testáveis.
 * A bolsa é o inventário do jogador (salvo no servidor); quem chega pela primeira vez ganha um kit.
 */

export type Qualidade = 'perfeito' | 'ok' | 'torto';
export type TipoFumo = 'cigarro' | 'enrolado';

export interface Bolsa {
  cigarros: number;
  /** Porções de tabaco (1 porção = 1 enrolado). */
  tabaco: number;
  sedas: number;
  enrolados: Qualidade[];
  isqueiro: boolean;
  /** Bebidas, comidas e cascos (veja `itens.ts`). */
  itens: Record<string, number>;
}

export const BOLSA_INICIAL: Bolsa = { cigarros: 10, tabaco: 12, sedas: 20, enrolados: [], isqueiro: true, itens: { agua: 1 } };

export const AVISO_SAUDE = 'Fumar faz mal à saúde. No jogo e na vida.';

export function novaBolsa(): Bolsa {
  return { ...BOLSA_INICIAL, enrolados: [], itens: { ...BOLSA_INICIAL.itens } };
}

export function podeEnrolar(b: Bolsa): boolean {
  return b.tabaco > 0 && b.sedas > 0;
}

/** Gasta tabaco e seda ao começar a enrolar (o material vai embora mesmo se der errado). */
export function gastarParaEnrolar(b: Bolsa): boolean {
  if (!podeEnrolar(b)) return false;
  b.tabaco--;
  b.sedas--;
  return true;
}

/** Escolhe o que fumar: prefere o enrolado (o mais bem feito primeiro); senão, cigarro do maço. */
export function pegarParaFumar(b: Bolsa): { tipo: TipoFumo; qualidade: Qualidade } | null {
  if (!b.isqueiro) return null;
  if (b.enrolados.length > 0) {
    const ordem: Qualidade[] = ['perfeito', 'ok', 'torto'];
    b.enrolados.sort((x, y) => ordem.indexOf(x) - ordem.indexOf(y));
    return { tipo: 'enrolado', qualidade: b.enrolados.shift()! };
  }
  if (b.cigarros > 0) {
    b.cigarros--;
    return { tipo: 'cigarro', qualidade: 'ok' };
  }
  return null;
}

// ───────────── minijogo de enrolar ─────────────

/** Etapa 1: segurar para espalhar o tabaco na seda. Nível 0..1; a zona boa é a do meio. */
export const ZONA_ESPALHAR: [number, number] = [0.45, 0.72];
/** Passou disso, a seda rasga. */
export const LIMITE_RASGAR = 0.95;

export function notaEspalhar(nivel: number): number {
  if (nivel >= LIMITE_RASGAR) return 0;
  const [a, b] = ZONA_ESPALHAR;
  if (nivel >= a && nivel <= b) return 1;
  const dist = nivel < a ? a - nivel : nivel - b;
  return Math.max(0, 1 - dist / 0.25);
}

/** Etapa 2: alternar esquerda/direita para enrolar. */
export const ALTERNANCIAS_ENROLAR = 14;
export const TEMPO_ENROLAR = 4;

export function notaEnrolar(alternancias: number, tempoGasto: number): number {
  const progresso = Math.min(1, alternancias / ALTERNANCIAS_ENROLAR);
  if (progresso < 1) return progresso * 0.6; // não terminou: fica frouxo
  return tempoGasto <= TEMPO_ENROLAR * 0.6 ? 1 : Math.max(0.6, 1 - (tempoGasto - TEMPO_ENROLAR * 0.6) / TEMPO_ENROLAR);
}

/** Etapa 3: fechar (lamber a cola) no momento certo. `pos` 0..1 do marcador. */
export const ZONA_FECHAR: [number, number] = [0.42, 0.58];

export function notaFechar(pos: number): number {
  const [a, b] = ZONA_FECHAR;
  if (pos >= a && pos <= b) return 1;
  const dist = pos < a ? a - pos : pos - b;
  return Math.max(0, 1 - dist / 0.2);
}

export interface ResultadoEnrolar {
  qualidade: Qualidade | null; // null = perdeu o material
  frase: string;
}

const FRASES: Record<Qualidade | 'perdido' | 'rasgou', string[]> = {
  perfeito: ['Perfeito! Sêo Zé aprovaria.', 'Coisa de profissional, visse?', 'Retinho que nem régua!'],
  ok: ['Tá bom, dá pro gasto.', 'Meio gordinho, mas serve.', 'Passável, oxe.'],
  torto: ['Ficou parecendo um pastel.', 'Torto que só a obra da prefeitura.', 'Isso aí é um cigarro ou uma minhoca?'],
  perdido: ['Desmanchou tudo. Lá se foi o tabaco.', 'Espalhou tabaco pela calçada inteira.', 'Fino que nem palito. Não deu.'],
  rasgou: ['Rasgou a seda! Muito tabaco, meu rei.'],
};

/** `rasgou` = passou do limite ao espalhar (a nota 0 sozinha também pode ser "tabaco de menos"). */
export function resultadoEnrolar(notas: [number, number, number], rng: () => number = Math.random, rasgou = false): ResultadoEnrolar {
  const pick = (k: keyof typeof FRASES) => FRASES[k][Math.floor(rng() * FRASES[k].length)];
  if (rasgou) return { qualidade: null, frase: pick('rasgou') };
  const media = (notas[0] + notas[1] + notas[2]) / 3;
  if (media < 0.35) return { qualidade: null, frase: pick('perdido') };
  const q: Qualidade = media >= 0.85 ? 'perfeito' : media >= 0.6 ? 'ok' : 'torto';
  return { qualidade: q, frase: pick(q) };
}

// ───────────── fumando ─────────────

export interface Fumando {
  tipo: TipoFumo;
  qualidade: Qualidade;
  /** Quanto falta do cigarro, 1 = inteiro, 0 = bituca. */
  restante: number;
}

/** Duração em segundos de um cigarro aceso parado. */
export function duracao(tipo: TipoFumo, q: Qualidade): number {
  const base = tipo === 'cigarro' ? 45 : 40;
  return base * (q === 'perfeito' ? 1.25 : q === 'torto' ? 0.6 : 1);
}

/** Chance de tossir a cada tragada (enrolado torto puxa mal). */
export function chanceTosse(tipo: TipoFumo, q: Qualidade): number {
  if (tipo === 'cigarro') return 0.12;
  return q === 'perfeito' ? 0.06 : q === 'ok' ? 0.15 : 0.35;
}

/** Fumando, o fôlego cai: correr fica mais lento. */
export const FATOR_CORRIDA_FUMANDO = 0.8;
