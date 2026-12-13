/**
 * Empregos (M5): garçom do Bar do Sêo Zé, Guarda do Bairro (GCM fictícia) e vendedor ambulante.
 * Regras puras: ponto, XP/nível, pagamento, licença, produtos do carrinho e minijogos.
 * Tudo em B$ (dinheiro de mentirinha, em centavos). Tom de comédia: a guarda não bate em ninguém.
 */
import type { Consumivel } from './itens';

export type EmpregoId = 'garcom' | 'gcm' | 'ambulante' | 'aviaozinho';
export const IDS_EMPREGOS: EmpregoId[] = ['garcom', 'gcm', 'ambulante', 'aviaozinho'];

export interface DefEmprego {
  id: EmpregoId;
  nome: string;
  icone: string;
  /** Onde bate o ponto (e pega o carrinho / a farda). */
  ponto: { x: number; z: number; raio: number; nome: string };
  /** Pagamento base por tarefa (centavos). */
  base: number;
  resumo: string;
}

export const EMPREGOS: Record<EmpregoId, DefEmprego> = {
  garcom: {
    id: 'garcom',
    nome: 'Garçom do Sêo Zé',
    icone: '🍺',
    ponto: { x: 23.2, z: -17.2, raio: 1.6, nome: 'Relógio de ponto do bar' },
    base: 250,
    resumo: 'Pega o pedido no balcão, enche o copo no ponto certo e leva na mesa. Gorjeta pela espuma e pela pressa.',
  },
  gcm: {
    id: 'gcm',
    nome: 'Guarda do Bairro',
    icone: '🛡️',
    ponto: { x: 44, z: 6.6, raio: 2.2, nome: 'Base da Guarda' },
    base: 400,
    resumo: 'Ronda com rádio e lanterna: acalma confusão no papo, acorda quem dormiu na praça e confere a licença dos ambulantes.',
  },
  ambulante: {
    id: 'ambulante',
    nome: 'Vendedor ambulante',
    icone: '🌽',
    ponto: { x: 16.5, z: 6.4, raio: 1.8, nome: 'Depósito dos carrinhos' },
    base: 0,
    resumo: 'Empurra o carrinho, vende milho, pipoca e picolé. Com licença (na Base da Guarda) vende mais e não leva advertência.',
  },
  aviaozinho: {
    id: 'aviaozinho',
    nome: 'Aviãozinho',
    icone: '📦',
    ponto: { x: -23, z: -6.4, raio: 1.4, nome: 'Orelhão do beco' },
    base: 600,
    resumo: 'Bico por fora: pega a "encomenda" no orelhão e leva para quem está esperando, sem farda e sem chamar atenção. Paga mais, mas se a Guarda abordar com encomenda no bolso, é xadrez, multa e perde tudo. O crime não compensa (muito).',
  },
};

// ───────────── aviãozinho ─────────────

/** Quantas encomendas cabem no bolso de cada vez. */
export const CARGA_AVIAOZINHO = 3;
/** Pego com encomenda: multa, minutos no xadrez da Guarda e a encomenda apreendida. */
export const MULTA_AVIAOZINHO = 2000;
export const TEMPO_XADREZ = 90_000;
/** Chance de cada entrega virar denúncia anônima no rádio da Guarda. */
export const CHANCE_DENUNCIA = 0.5;
/** O xadrez (gaiola na frente da Base da Guarda) e onde o detido sai. */
export const XADREZ = { x: 47.6, z: 6.1, saida: { x: 45.6, z: 5.6 } };

/** Distância para atender (entregar, acalmar, acordar, vender). */
export const ALCANCE_TRABALHO = 1.9;

// ───────────── XP e nível ─────────────

export function nivel(xp: number): number {
  return 1 + Math.floor(Math.sqrt(Math.max(0, xp) / 60));
}
/** XP que falta para o próximo nível. */
export function xpProximo(xp: number): { nivel: number; falta: number; total: number } {
  const n = nivel(xp);
  const alvo = 60 * n * n;
  const antes = 60 * (n - 1) * (n - 1);
  return { nivel: n, falta: alvo - xp, total: alvo - antes };
}
/** Bônus de salário pelo nível (até +50%). */
export const bonusNivel = (xp: number): number => Math.min(1.5, 1 + 0.05 * (nivel(xp) - 1));

// ───────────── carrinho do ambulante ─────────────

export interface Produto {
  id: Extract<Consumivel, 'milho' | 'pipoca' | 'picole'>;
  preco: number;
}
export const PRODUTOS: Produto[] = [
  { id: 'milho', preco: 500 },
  { id: 'pipoca', preco: 400 },
  { id: 'picole', preco: 300 },
];
export const produto = (id: unknown): Produto | undefined => PRODUTOS.find((p) => p.id === id);
/** Quanto do preço fica com o vendedor (o resto paga o produto). */
export const MARGEM_AMBULANTE = 0.6;
export const PRECO_LICENCA = 1500;
/** A licença vale 2 horas (tempo real). */
export const DURACAO_LICENCA = 2 * 60 * 60 * 1000;
/** Duas advertências sem licença: multa e o carrinho vai pro depósito. */
export const MULTA_SEM_LICENCA = 1000;

// ───────────── garçom ─────────────

/** Bebidas que os fregueses pedem (e que um jogador pode pedir ao garçom). */
export const PEDIDOS_GARCOM = ['cerveja', 'refri', 'agua', 'cachaca'] as const;
export type PedidoGarcom = (typeof PEDIDOS_GARCOM)[number];
/** Ponto ideal do copo cheio (0..1) e a tolerância (fora disso transborda ou fica faltando). */
export const COPO = { alvo: 0.86, faixa: 0.08 };

/** Qualidade do copo (0..1) pelo nível em que soltou. */
export function qualidadeCopo(nivelSoltou: number): number {
  const d = Math.abs(nivelSoltou - COPO.alvo);
  if (nivelSoltou > 1) return 0; // derramou tudo
  return Math.max(0, 1 - d / (COPO.faixa * 2.5));
}

/** Pagamento de uma entrega: base × nível + gorjeta (copo bem tirado e rapidez). */
export function pagamentoServir(xp: number, qualidade: number, segundos: number, paraJogador: boolean): { salario: number; gorjeta: number } {
  const base = EMPREGOS.garcom.base * (paraJogador ? 0.6 : 1);
  const rapidez = Math.max(0.3, Math.min(1, 1 - (segundos - 25) / 90));
  const salario = Math.round(base * bonusNivel(xp));
  const gorjeta = Math.round(EMPREGOS.garcom.base * 0.9 * qualidade * rapidez);
  return { salario, gorjeta };
}

/** Acalmar a confusão: base × nível × (0,6 + 0,4 × qualidade do papo). */
export function pagamentoAcalmar(xp: number, qualidade: number): number {
  return Math.round(EMPREGOS.gcm.base * bonusNivel(xp) * (0.6 + 0.4 * Math.max(0, Math.min(1, qualidade))));
}

/** Minijogo de acalmar: sequência de "respira" (teclas) que o guarda repete. */
export const TECLAS_ACALMAR = ['W', 'A', 'S', 'D'] as const;
export function sequenciaAcalmar(r: () => number, n = 5): string[] {
  return Array.from({ length: n }, () => TECLAS_ACALMAR[Math.floor(r() * TECLAS_ACALMAR.length)]);
}

/** Tempo mínimo de um minijogo (o servidor recusa resultado mais rápido que isso). */
export const MINIJOGO_MIN_MS = { copo: 900, acalmar: 1500 } as const;
export type Minijogo = keyof typeof MINIJOGO_MIN_MS;

/** Frases de comédia leve. */
export const FALAS = {
  pedido: ['Ô garçom! Me vê {item}!', 'Chefia, desce {item} aqui!', 'Moço, traz {item}?'],
  demora: ['Cadê meu pedido, chefia?', 'Tá vindo de jegue esse pedido?'],
  obrigado: ['Valeu, chefia!', 'Agora sim!', 'Isso que é serviço!'],
  confusao: ['Foi pênalti SIM!', 'Teu time é de várzea!', 'Furou a fila do milho!', 'Pisou no meu chinelo!', 'Essa música é minha!'],
  calmo: ['Tá bom, tá bom…', 'Foi mal aí, parceiro.', 'Bora tomar um caldinho?'],
  dormindo: ['Zzz…', 'Zzz… só mais cinco minutinhos…'],
  acordou: ['Ahn? Que horas são?', 'Já amanheceu?!'],
  esperando: ['Psiu… chegou a encomenda?', 'Tô aqui de bobeira, só esperando…', 'Assobiando, nada a declarar…'],
  compra: ['Me vê {produto}!', 'Tem {produto} aí?', 'Quero {produto}, por favor!'],
} as const;

/** Como o freguês pede (com o artigo certo: "um guaraná", "uma pipoca"). */
export const COM_ARTIGO: Partial<Record<Consumivel, string>> = {
  cerveja: 'uma cerveja',
  refri: 'um guaraná',
  agua: 'uma água',
  cachaca: 'uma cachacinha',
  milho: 'um milho',
  pipoca: 'uma pipoca',
  picole: 'um picolé',
};

export function fala(r: () => number, tipo: keyof typeof FALAS, troca: Record<string, string> = {}): string {
  const l = FALAS[tipo];
  let f: string = l[Math.floor(r() * l.length)];
  for (const [k, v] of Object.entries(troca)) f = f.replace(`{${k}}`, v);
  return f;
}
