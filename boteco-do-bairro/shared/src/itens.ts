/**
 * Catálogo de itens e lojas. Dinheiro de mentirinha (B$, "bairrinho"), sempre em centavos:
 * não existe compra com dinheiro real nem saque. Marcas e nomes são fictícios.
 */
import { BAR_AREA_EXTERNA, PREDIOS, type Rect } from './layout';

export const MOEDA = 'B$';

/** "B$ 12,50" */
export function formatarDinheiro(centavos: number): string {
  const neg = centavos < 0;
  const c = Math.abs(Math.round(centavos));
  const reais = Math.floor(c / 100);
  const cent = String(c % 100).padStart(2, '0');
  const milhar = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${neg ? '-' : ''}${MOEDA} ${milhar},${cent}`;
}

/** Itens que ficam na bolsa e se usam com V (bebe, come ou joga a água). */
export const CONSUMIVEIS = ['cerveja', 'latinha', 'cachaca', 'refri', 'agua', 'espetinho', 'caldinho', 'amendoim', 'salgadinho', 'milho', 'pipoca', 'picole'] as const;
export type Consumivel = (typeof CONSUMIVEIS)[number];
/** Garrafa vazia: volta no balcão por uns trocados. */
export const CASCO = 'casco';

export interface DefConsumivel {
  id: Consumivel;
  nome: string;
  icone: string;
  tipo: 'bebida' | 'comida';
  /** Quanto álcool vai para o estômago (veja embriaguez.ts). */
  alcool: number;
  /** Quanto "forra o estômago" (segura a absorção e o enjoo). */
  comida: number;
  /** Água: baixa o teor e a ressaca. */
  agua: boolean;
  /** Deixa um casco de garrafa na bolsa. */
  casco: boolean;
  /** Segundos com a mão na boca. */
  tempo: number;
}

export const DEF_CONSUMIVEIS: Record<Consumivel, DefConsumivel> = {
  cerveja: { id: 'cerveja', nome: 'Cerveja Siri Lager 600 ml', icone: '🍺', tipo: 'bebida', alcool: 0.13, comida: 0, agua: false, casco: true, tempo: 2.2 },
  latinha: { id: 'latinha', nome: 'Latinha Siri Lager', icone: '🥫', tipo: 'bebida', alcool: 0.09, comida: 0, agua: false, casco: false, tempo: 1.8 },
  cachaca: { id: 'cachaca', nome: 'Dose de Caninha Arretada', icone: '🥃', tipo: 'bebida', alcool: 0.2, comida: 0, agua: false, casco: false, tempo: 1.2 },
  refri: { id: 'refri', nome: 'Guaraná Cajuí', icone: '🥤', tipo: 'bebida', alcool: 0, comida: 0.05, agua: false, casco: false, tempo: 1.8 },
  agua: { id: 'agua', nome: 'Água mineral', icone: '💧', tipo: 'bebida', alcool: 0, comida: 0, agua: true, casco: false, tempo: 1.6 },
  espetinho: { id: 'espetinho', nome: 'Espetinho de carne', icone: '🍢', tipo: 'comida', alcool: 0, comida: 0.45, agua: false, casco: false, tempo: 2 },
  caldinho: { id: 'caldinho', nome: 'Caldinho de feijão', icone: '🍲', tipo: 'comida', alcool: 0, comida: 0.5, agua: false, casco: false, tempo: 2 },
  amendoim: { id: 'amendoim', nome: 'Amendoim torrado', icone: '🥜', tipo: 'comida', alcool: 0, comida: 0.2, agua: false, casco: false, tempo: 1.4 },
  salgadinho: { id: 'salgadinho', nome: 'Salgadinho de milho', icone: '🍿', tipo: 'comida', alcool: 0, comida: 0.25, agua: false, casco: false, tempo: 1.4 },
  // do carrinho do ambulante (M5)
  milho: { id: 'milho', nome: 'Milho verde na manteiga', icone: '🌽', tipo: 'comida', alcool: 0, comida: 0.4, agua: false, casco: false, tempo: 2 },
  pipoca: { id: 'pipoca', nome: 'Pipoca doce', icone: '🥡', tipo: 'comida', alcool: 0, comida: 0.2, agua: false, casco: false, tempo: 1.6 },
  picole: { id: 'picole', nome: 'Picolé de cajá', icone: '🍡', tipo: 'comida', alcool: 0, comida: 0.1, agua: true, casco: false, tempo: 1.6 },
};

export function ehConsumivel(x: unknown): x is Consumivel {
  return typeof x === 'string' && (CONSUMIVEIS as readonly string[]).includes(x);
}

/** O que se compra: um consumível ou um item de fumo. */
export type ItemLoja = Consumivel | 'maco' | 'tabaco' | 'sedas' | 'isqueiro';

export interface DefItemFumo {
  id: 'maco' | 'tabaco' | 'sedas' | 'isqueiro';
  nome: string;
  detalhe: string;
  icone: string;
}
export const DEF_FUMO: Record<DefItemFumo['id'], DefItemFumo> = {
  maco: { id: 'maco', nome: 'Maço de cigarro', detalhe: '10 cigarros', icone: '🚬' },
  tabaco: { id: 'tabaco', nome: 'Tabaco de enrolar', detalhe: '6 porções', icone: '🍂' },
  sedas: { id: 'sedas', nome: 'Bloco de seda', detalhe: '20 sedas', icone: '📜' },
  isqueiro: { id: 'isqueiro', nome: 'Isqueiro', detalhe: 'pra acender', icone: '🔥' },
};

export function nomeItem(id: ItemLoja): { nome: string; icone: string; detalhe: string } {
  if (ehConsumivel(id)) {
    const d = DEF_CONSUMIVEIS[id];
    return { nome: d.nome, icone: d.icone, detalhe: d.tipo === 'comida' ? 'forra o estômago' : d.alcool > 0 ? 'tem álcool' : d.agua ? 'hidrata (e acorda os outros)' : 'sem álcool' };
  }
  const d = DEF_FUMO[id];
  return { nome: d.nome, icone: d.icone, detalhe: d.detalhe };
}

// ───────────── lojas ─────────────

export type LojaId = 'mercadinho' | 'bar' | 'xe' | 'pelox';

export interface DefLoja {
  id: LojaId;
  nome: string;
  /** Ponto de atendimento (centro do balcão) e alcance. */
  balcao: { x: number; z: number; meiaLargura: number; meiaProfundidade: number };
  itens: { id: ItemLoja; preco: number }[];
  /** Avisos discretos no rodapé da loja. */
  avisos: string[];
  /** Pode pendurar na conta da mesa. */
  conta: boolean;
}

export const AVISO_ALCOOL = 'Beba com moderação. Se beber, não dirija.';

export const LOJAS: Record<LojaId, DefLoja> = {
  mercadinho: {
    id: 'mercadinho',
    nome: 'Mercadinho Arretado',
    // caixa registradora; atende de qualquer lado
    balcao: { x: -10.6, z: -10.2, meiaLargura: 2.1, meiaProfundidade: 1.8 },
    itens: [
      { id: 'agua', preco: 250 },
      { id: 'refri', preco: 400 },
      { id: 'latinha', preco: 450 },
      { id: 'salgadinho', preco: 500 },
      { id: 'maco', preco: 1200 },
      { id: 'tabaco', preco: 800 },
      { id: 'sedas', preco: 300 },
      { id: 'isqueiro', preco: 400 },
    ],
    avisos: ['Fumar faz mal à saúde. No jogo e na vida.', AVISO_ALCOOL],
    conta: false,
  },
  bar: {
    id: 'bar',
    nome: 'Bar do Sêo Zé',
    // frente do balcão (lado dos banquinhos)
    balcao: { x: 16.5, z: -18.3, meiaLargura: 5, meiaProfundidade: 1.3 },
    itens: [
      { id: 'cerveja', preco: 900 },
      { id: 'cachaca', preco: 400 },
      { id: 'refri', preco: 500 },
      { id: 'agua', preco: 300 },
      { id: 'espetinho', preco: 700 },
      { id: 'caldinho', preco: 600 },
      { id: 'amendoim', preco: 300 },
    ],
    avisos: [AVISO_ALCOOL],
    conta: true,
  },
  xe: {
    id: 'xe',
    nome: 'Xê Music Bar',
    // balcão de paletes na parede da direita, do lado de dentro
    balcao: { x: 38.0, z: -15.5, meiaLargura: 1.1, meiaProfundidade: 3.2 },
    itens: [
      { id: 'latinha', preco: 700 },
      { id: 'cerveja', preco: 1100 },
      { id: 'cachaca', preco: 600 },
      { id: 'refri', preco: 600 },
      { id: 'agua', preco: 400 },
      { id: 'amendoim', preco: 400 },
    ],
    avisos: [AVISO_ALCOOL, 'Proibido fumar dentro da casa.'],
    conta: false,
  },
  pelox: {
    id: 'pelox',
    nome: 'Conveniência Pelox',
    // janelinha do caixa na frente da conveniência do posto
    balcao: { x: -36.8, z: 17.4, meiaLargura: 2.2, meiaProfundidade: 1.2 },
    itens: [
      { id: 'agua', preco: 300 },
      { id: 'refri', preco: 550 },
      { id: 'latinha', preco: 600 },
      { id: 'salgadinho', preco: 650 },
      { id: 'amendoim', preco: 450 },
      { id: 'maco', preco: 1400 },
      { id: 'isqueiro', preco: 500 },
    ],
    avisos: ['Fumar faz mal à saúde. No jogo e na vida.', 'Proibido fumar perto das bombas!', AVISO_ALCOOL],
    conta: false,
  },
};

/** Loja cujo balcão está ao alcance, se houver. */
export function lojaPerto(x: number, z: number): LojaId | null {
  for (const l of Object.values(LOJAS)) {
    const b = l.balcao;
    if (Math.abs(x - b.x) <= b.meiaLargura && Math.abs(z - b.z) <= b.meiaProfundidade) return l.id;
  }
  return null;
}

// ───────────── dia de jogo ─────────────

/** Noite de jogo na TV do bar (Taça do Bairro, fictícia): das 21h às 23h do relógio do jogo. */
export const JANELA_JOGO = { inicio: 21 * 60, fim: 23 * 60 };
export function horaDoJogo(minutoDoDia: number): boolean {
  const m = ((minutoDoDia % 1440) + 1440) % 1440;
  return m >= JANELA_JOGO.inicio && m < JANELA_JOGO.fim;
}
/** Em hora de jogo, o Sêo Zé sobe o preço da cerveja e do espetinho (arredonda para 50 centavos). */
export const ITENS_DIA_DE_JOGO: ItemLoja[] = ['cerveja', 'espetinho'];
export const ACRESCIMO_JOGO = 0.3;
export function precoItem(loja: LojaId, item: ItemLoja, diaDeJogo: boolean): number | null {
  const e = LOJAS[loja].itens.find((i) => i.id === item);
  if (!e) return null;
  if (loja === 'bar' && diaDeJogo && ITENS_DIA_DE_JOGO.includes(item)) return Math.round((e.preco * (1 + ACRESCIMO_JOGO)) / 50) * 50;
  return e.preco;
}

// ───────────── área do bar (para rachar a conta) ─────────────

const BAR = PREDIOS.find((p) => p.id === 'bar')!;
const AREAS_BAR: Rect[] = [BAR, BAR_AREA_EXTERNA];
export function noBar(x: number, z: number): boolean {
  return AREAS_BAR.some((r) => x >= r.x0 - 0.5 && x <= r.x1 + 0.5 && z >= r.z0 - 0.5 && z <= r.z1 + 0.5);
}
