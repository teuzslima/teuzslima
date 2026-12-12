/**
 * Economia do jogador: carteira (centavos) + bolsa. Funções puras, usadas pelo servidor
 * (autoridade online) e pelo cliente sozinho (offline). Todas mudam o perfil recebido.
 */
import { BOLSA_INICIAL, gastarParaEnrolar, novaBolsa, pegarParaFumar, type Bolsa, type Qualidade, type TipoFumo } from './fumo';
import { CASCO, DEF_CONSUMIVEIS, ehConsumivel, nomeItem, precoItem, type Consumivel, type ItemLoja, type LojaId } from './itens';

export interface Perfil {
  carteira: number;
  bolsa: Bolsa;
}

/** Quem chega pela primeira vez. */
export const CARTEIRA_INICIAL = 10000;
/** Quanto o balcão paga por casco devolvido. */
export const VALOR_CASCO = 50;
/** Mesada diária (primeira entrada do dia real). */
export const MESADA = 3000;

export const LIMITES_BOLSA = { cigarros: 40, tabaco: 30, sedas: 60, enrolados: 10, item: 12, cascos: 30 };
/** Conta da mesa não passa disso (o Sêo Zé não é banco). */
export const LIMITE_CONTA = 30000;
export const PIX_MAXIMO = 50000;

export function novoPerfil(): Perfil {
  return { carteira: CARTEIRA_INICIAL, bolsa: novaBolsa() };
}

export interface Resultado {
  ok: boolean;
  msg: string;
}

const falha = (msg: string): Resultado => ({ ok: false, msg });

// ───────────── compra ─────────────

export interface Compra extends Resultado {
  /** Preço cobrado (ou pendurado). */
  preco: number;
}

/**
 * Compra no balcão. Com `naConta`, o item sai mas o valor vai para a conta da mesa
 * (quem chama soma em `contaAtual` e respeita o LIMITE_CONTA).
 */
export function comprar(
  p: Perfil,
  loja: LojaId,
  item: ItemLoja,
  opts: { diaDeJogo?: boolean; naConta?: boolean; contaAtual?: number } = {},
): Compra {
  const preco = precoItem(loja, item, opts.diaDeJogo ?? false);
  if (preco === null) return { ...falha('Isso não tem aqui não.'), preco: 0 };
  if (opts.naConta) {
    if ((opts.contaAtual ?? 0) + preco > LIMITE_CONTA) return { ...falha('A conta da mesa já tá alta demais. Racha primeiro!'), preco: 0 };
  } else if (p.carteira < preco) return { ...falha('Dinheiro não dá. Fiado só amanhã!'), preco: 0 };
  const b = p.bolsa;
  const cheio = (msg: string) => ({ ...falha(msg), preco: 0 });
  switch (item) {
    case 'maco':
      if (b.cigarros + 10 > LIMITES_BOLSA.cigarros) return cheio('Já tem cigarro demais na bolsa.');
      b.cigarros += 10;
      break;
    case 'tabaco':
      if (b.tabaco + 6 > LIMITES_BOLSA.tabaco) return cheio('Já tem tabaco demais na bolsa.');
      b.tabaco += 6;
      break;
    case 'sedas':
      if (b.sedas + 20 > LIMITES_BOLSA.sedas) return cheio('Já tem seda demais na bolsa.');
      b.sedas += 20;
      break;
    case 'isqueiro':
      if (b.isqueiro) return cheio('Você já tem isqueiro.');
      b.isqueiro = true;
      break;
    default: {
      const n = b.itens[item] ?? 0;
      if (n + 1 > LIMITES_BOLSA.item) return cheio('Não cabe mais isso na bolsa.');
      b.itens[item] = n + 1;
    }
  }
  if (!opts.naConta) p.carteira -= preco;
  const nome = nomeItem(item).nome.toLowerCase();
  return { ok: true, msg: opts.naConta ? `Pendurou na conta: ${nome}.` : `Comprou: ${nome}.`, preco };
}

// ───────────── consumo ─────────────

export interface Consumo extends Resultado {
  item?: Consumivel;
}

/** Bebe/come um item da bolsa (cerveja deixa o casco). Os efeitos no corpo ficam em embriaguez.ts. */
export function consumir(p: Perfil, item: string): Consumo {
  if (!ehConsumivel(item)) return falha('Isso não se consome.');
  const n = p.bolsa.itens[item] ?? 0;
  if (n <= 0) return falha('Acabou.');
  p.bolsa.itens[item] = n - 1;
  const d = DEF_CONSUMIVEIS[item];
  if (d.casco) p.bolsa.itens[CASCO] = Math.min(LIMITES_BOLSA.cascos, (p.bolsa.itens[CASCO] ?? 0) + 1);
  return { ok: true, msg: '', item };
}

/** Devolve os cascos no balcão. */
export function devolverCascos(p: Perfil): Resultado & { valor: number } {
  const n = p.bolsa.itens[CASCO] ?? 0;
  if (n <= 0) return { ...falha('Você não tem casco pra devolver.'), valor: 0 };
  const valor = n * VALOR_CASCO;
  p.bolsa.itens[CASCO] = 0;
  p.carteira += valor;
  return { ok: true, msg: `Devolveu ${n} casco${n > 1 ? 's' : ''}.`, valor };
}

// ───────────── fumo (mesmas regras de fumo.ts, pela economia) ─────────────

export function fumarDaBolsa(p: Perfil): { tipo: TipoFumo; qualidade: Qualidade } | null {
  return pegarParaFumar(p.bolsa);
}
export function comecarEnrolar(p: Perfil): boolean {
  return gastarParaEnrolar(p.bolsa);
}
export function guardarEnrolado(p: Perfil, q: Qualidade): boolean {
  if (p.bolsa.enrolados.length >= LIMITES_BOLSA.enrolados) return false;
  p.bolsa.enrolados.push(q);
  return true;
}

// ───────────── conta da mesa e pix ─────────────

export interface Rateio {
  /** Quanto cada um pagou (mesma ordem das carteiras). */
  pagos: number[];
  /** O que ficou pendurado (alguém sem dinheiro). */
  resto: number;
}

/** Racha a conta em partes iguais; quem não tem a parte inteira paga o que tem. */
export function rachar(total: number, carteiras: number[]): Rateio {
  if (total <= 0 || carteiras.length === 0) return { pagos: carteiras.map(() => 0), resto: Math.max(0, total) };
  const n = carteiras.length;
  const base = Math.floor(total / n);
  let sobra = total - base * n; // centavos que não dividem: os primeiros pagam 1 a mais
  const pagos = carteiras.map((c) => {
    const parte = base + (sobra-- > 0 ? 1 : 0);
    return Math.max(0, Math.min(c, parte));
  });
  return { pagos, resto: total - pagos.reduce((a, b) => a + b, 0) };
}

/** Valida um pix: valor em centavos, inteiro, positivo, dentro do limite e do saldo. */
export function validarPix(valor: unknown, saldo: number): Resultado {
  if (typeof valor !== 'number' || !Number.isInteger(valor) || valor <= 0) return falha('Valor inválido.');
  if (valor > PIX_MAXIMO) return falha('Pix acima do limite do bairro.');
  if (valor > saldo) return falha('Saldo insuficiente.');
  return { ok: true, msg: '' };
}

/** Lê "/pix Nome 12,50" → { nome, centavos }. Aceita "12", "12,5", "12.50". */
export function lerComandoPix(texto: string): { nome: string; centavos: number } | null {
  const m = /^\/pix\s+(.+?)\s+(\d{1,6}(?:[.,]\d{1,2})?)\s*$/i.exec(texto.trim());
  if (!m) return null;
  const [inteiro, dec = ''] = m[2].replace(',', '.').split('.');
  const centavos = Number(inteiro) * 100 + Number(dec.padEnd(2, '0'));
  return { nome: m[1].trim(), centavos };
}

// ───────────── carregar do banco ─────────────

const inteiro = (v: unknown, min: number, max: number, padrao: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : padrao;

/** Valida uma bolsa vinda do banco (ou de qualquer lugar); campos ruins voltam ao padrão. */
export function validarBolsa(x: unknown): Bolsa {
  const b = novaBolsa();
  if (!x || typeof x !== 'object') return b;
  const o = x as Record<string, unknown>;
  b.cigarros = inteiro(o.cigarros, 0, LIMITES_BOLSA.cigarros, BOLSA_INICIAL.cigarros);
  b.tabaco = inteiro(o.tabaco, 0, LIMITES_BOLSA.tabaco, BOLSA_INICIAL.tabaco);
  b.sedas = inteiro(o.sedas, 0, LIMITES_BOLSA.sedas, BOLSA_INICIAL.sedas);
  b.isqueiro = o.isqueiro !== false;
  b.enrolados = Array.isArray(o.enrolados)
    ? (o.enrolados.filter((q) => q === 'perfeito' || q === 'ok' || q === 'torto') as Qualidade[]).slice(0, LIMITES_BOLSA.enrolados)
    : [];
  b.itens = {};
  if (o.itens && typeof o.itens === 'object') {
    for (const [k, v] of Object.entries(o.itens as Record<string, unknown>)) {
      if (ehConsumivel(k)) b.itens[k] = inteiro(v, 0, LIMITES_BOLSA.item, 0);
      else if (k === CASCO) b.itens[k] = inteiro(v, 0, LIMITES_BOLSA.cascos, 0);
    }
  }
  return b;
}
