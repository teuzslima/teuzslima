/**
 * Loja do balcão do mercadinho. Dinheiro de mentirinha (B$, "bairrinho"):
 * não existe compra com dinheiro real nem saque. Regras puras e testáveis.
 */
import type { Bolsa } from './fumo';

export const MOEDA = 'B$';
export const CARTEIRA_INICIAL = 60;

export type ItemLoja = 'maco' | 'tabaco' | 'sedas' | 'isqueiro';

export interface DefItem {
  id: ItemLoja;
  nome: string;
  detalhe: string;
  preco: number;
  icone: string;
}

export const ITENS_LOJA: DefItem[] = [
  { id: 'maco', nome: 'Maço de cigarro', detalhe: '10 cigarros', preco: 12, icone: '🚬' },
  { id: 'tabaco', nome: 'Tabaco de enrolar', detalhe: '6 porções', preco: 8, icone: '🍂' },
  { id: 'sedas', nome: 'Bloco de seda', detalhe: '20 sedas', preco: 3, icone: '📜' },
  { id: 'isqueiro', nome: 'Isqueiro', detalhe: 'pra acender', preco: 4, icone: '🔥' },
];

/** Limites da bolsa: ninguém sai do mercadinho com um caminhão de cigarro. */
export const LIMITES_BOLSA = { cigarros: 40, tabaco: 30, sedas: 60 };

export interface ResultadoCompra {
  ok: boolean;
  carteira: number;
  msg: string;
}

/** Compra um item: tira da carteira e põe na bolsa (muda `bolsa`). */
export function comprar(carteira: number, bolsa: Bolsa, item: ItemLoja): ResultadoCompra {
  const def = ITENS_LOJA.find((i) => i.id === item);
  if (!def) return { ok: false, carteira, msg: 'Isso não tem aqui não.' };
  if (carteira < def.preco) return { ok: false, carteira, msg: 'Dinheiro não dá. Fiado só amanhã!' };
  switch (item) {
    case 'maco':
      if (bolsa.cigarros + 10 > LIMITES_BOLSA.cigarros) return { ok: false, carteira, msg: 'Já tem cigarro demais na bolsa.' };
      bolsa.cigarros += 10;
      break;
    case 'tabaco':
      if (bolsa.tabaco + 6 > LIMITES_BOLSA.tabaco) return { ok: false, carteira, msg: 'Já tem tabaco demais na bolsa.' };
      bolsa.tabaco += 6;
      break;
    case 'sedas':
      if (bolsa.sedas + 20 > LIMITES_BOLSA.sedas) return { ok: false, carteira, msg: 'Já tem seda demais na bolsa.' };
      bolsa.sedas += 20;
      break;
    case 'isqueiro':
      if (bolsa.isqueiro) return { ok: false, carteira, msg: 'Você já tem isqueiro.' };
      bolsa.isqueiro = true;
      break;
  }
  return { ok: true, carteira: carteira - def.preco, msg: `Comprou: ${def.nome.toLowerCase()}.` };
}

/** Balcão (caixa registradora) do mercadinho e o raio para atender. */
export const BALCAO_MERCADINHO = { x: -10.6, z: -10.2, raio: 2.2 };

export function pertoDoBalcao(x: number, z: number): boolean {
  return Math.hypot(x - BALCAO_MERCADINHO.x, z - BALCAO_MERCADINHO.z) <= BALCAO_MERCADINHO.raio;
}
