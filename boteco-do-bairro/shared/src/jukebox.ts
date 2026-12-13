import { mulberry32 } from './sinuca';

/**
 * Jukebox do Sêo Zé (M4). Músicas fictícias, tocadas por síntese no navegador (sem arquivo de áudio).
 * Regras puras: fila, voto e "furar fila" pagando. O servidor guarda a fila e o que está tocando;
 * cada cliente toca a mesma música a partir do mesmo segundo (relógio do servidor).
 */

export type Genero = 'forro' | 'brega' | 'axe' | 'samba' | 'piseiro' | 'arrocha';

export interface Musica {
  id: string;
  titulo: string;
  artista: string;
  genero: Genero;
  bpm: number;
  /** Duração (s). */
  dur: number;
  /** Semente da melodia. */
  seed: number;
  /** Tom (semitons acima de Lá 220). */
  tom: number;
}

/** Tudo inventado: títulos e artistas não existem. */
export const MUSICAS: Musica[] = [
  { id: 'forro-do-farol', titulo: 'Forró do Farol', artista: 'Trio Mandacaru de Lata', genero: 'forro', bpm: 128, dur: 132, seed: 11, tom: 0 },
  { id: 'xote-da-praca', titulo: 'Xote da Praça', artista: 'Zé do Triângulo', genero: 'forro', bpm: 104, dur: 140, seed: 23, tom: 5 },
  { id: 'caju-amargo', titulo: 'Caju Amargo', artista: 'Banda Saudade de Ontem', genero: 'brega', bpm: 92, dur: 150, seed: 37, tom: 3 },
  { id: 'liguei-bebado', titulo: 'Liguei Pra Tu (de Novo)', artista: 'Marquinhos do Teclado', genero: 'arrocha', bpm: 76, dur: 156, seed: 41, tom: 7 },
  { id: 'carnaval-da-orla', titulo: 'Carnaval da Orla', artista: 'Axé Maré Cheia', genero: 'axe', bpm: 140, dur: 124, seed: 53, tom: 2 },
  { id: 'samba-do-boteco', titulo: 'Samba do Boteco', artista: 'Pagode da Esquina', genero: 'samba', bpm: 100, dur: 138, seed: 67, tom: 9 },
  { id: 'paredao-no-posto', titulo: 'Paredão no Posto', artista: 'Piseiro Turbo', genero: 'piseiro', bpm: 150, dur: 120, seed: 79, tom: 4 },
  { id: 'vaqueiro-de-moto', titulo: 'Vaqueiro de Moto', artista: 'Os Cabras da Peste', genero: 'forro', bpm: 136, dur: 128, seed: 83, tom: 10 },
  { id: 'luar-de-aracaju', titulo: 'Luar na Coroa do Meio', artista: 'Seresta do Sêo Zé', genero: 'brega', bpm: 84, dur: 148, seed: 97, tom: 0 },
  { id: 'cerveja-e-saudade', titulo: 'Cerveja e Saudade', artista: 'Arrocha da Madrugada', genero: 'arrocha', bpm: 72, dur: 160, seed: 101, tom: 2 },
];

export const JUKEBOX = {
  /** Pôr uma música na fila (centavos). */
  precoPedir: 100,
  /** Furar a fila (centavos, além do pedido). */
  precoFurar: 500,
  maxFila: 10,
  /** Pedidos de uma mesma pessoa esperando na fila. */
  maxPorPessoa: 2,
  /** Onde fica (mundo) e alcance para mexer nela. */
  x: 9.75,
  z: -20.6,
  alcance: 2.6,
} as const;

export function musica(id: string): Musica | undefined {
  return MUSICAS.find((m) => m.id === id);
}

export interface Pedido {
  /** Id único do pedido na sala. */
  n: number;
  musica: string;
  /** Quem pediu (id interno) e nome visível. */
  por: string;
  nome: string;
  votos: string[];
  /** Pagou para furar a fila: quando (ordem entre os furões). 0 = não furou. */
  furou: number;
  /** Ordem de chegada. */
  ordem: number;
}

/** Ordem de tocar: quem furou (na ordem em que furou), depois mais votados, depois quem chegou antes. */
export function ordenarFila(fila: Pedido[]): Pedido[] {
  return [...fila].sort((a, b) => {
    if (a.furou && b.furou) return a.furou - b.furou;
    if (a.furou || b.furou) return a.furou ? -1 : 1;
    if (b.votos.length !== a.votos.length) return b.votos.length - a.votos.length;
    return a.ordem - b.ordem;
  });
}

export type ResultadoJuke = { ok: true; msg: string } | { ok: false; msg: string };

export function podePedir(fila: Pedido[], musicaId: unknown, por: string, carteira: number): ResultadoJuke {
  const m = typeof musicaId === 'string' ? musica(musicaId) : undefined;
  if (!m) return { ok: false, msg: 'Essa música não tem na jukebox.' };
  if (fila.length >= JUKEBOX.maxFila) return { ok: false, msg: 'A fila tá cheia. Espere tocar algumas.' };
  if (fila.filter((p) => p.por === por).length >= JUKEBOX.maxPorPessoa) return { ok: false, msg: `Você já tem ${JUKEBOX.maxPorPessoa} na fila. Deixa a turma pedir também!` };
  if (fila.some((p) => p.musica === m.id)) return { ok: false, msg: 'Essa já tá na fila. Vote nela!' };
  if (carteira < JUKEBOX.precoPedir) return { ok: false, msg: 'Sem trocado para a jukebox.' };
  return { ok: true, msg: `"${m.titulo}" na fila.` };
}

/** Voto: um por pessoa por pedido; votar de novo tira o voto. Quem pediu não vota no próprio. */
export function votar(fila: Pedido[], n: unknown, quem: string): ResultadoJuke {
  const p = fila.find((x) => x.n === n);
  if (!p) return { ok: false, msg: 'Esse pedido já tocou.' };
  if (p.por === quem) return { ok: false, msg: 'Votar na própria música não vale!' };
  const i = p.votos.indexOf(quem);
  if (i >= 0) {
    p.votos.splice(i, 1);
    return { ok: true, msg: 'Voto retirado.' };
  }
  p.votos.push(quem);
  return { ok: true, msg: `Votou em "${musica(p.musica)?.titulo}".` };
}

export function podeFurar(fila: Pedido[], n: unknown, carteira: number): ResultadoJuke {
  const p = fila.find((x) => x.n === n);
  if (!p) return { ok: false, msg: 'Esse pedido já tocou.' };
  if (p.furou) return { ok: false, msg: 'Essa já furou a fila.' };
  if (carteira < JUKEBOX.precoFurar) return { ok: false, msg: 'Furar a fila custa mais do que você tem.' };
  return { ok: true, msg: `"${musica(p.musica)?.titulo}" furou a fila!` };
}

/** Sem pedidos, a jukebox toca a "rádio do bar": uma sequência fixa que depende só do relógio. */
export function radio(ms: number): { musica: Musica; inicio: number } {
  const total = MUSICAS.reduce((s, m) => s + m.dur + 4, 0) * 1000;
  const ciclo = Math.floor(ms / total);
  let t = ms - ciclo * total;
  for (const m of MUSICAS) {
    const d = (m.dur + 4) * 1000;
    if (t < d) return { musica: m, inicio: ms - t };
    t -= d;
  }
  return { musica: MUSICAS[0], inicio: ms };
}

// ───────────────────────────── composição (determinística) ─────────────────────────────

export interface Nota {
  /** Tempo em batidas desde o começo. */
  t: number;
  /** Duração em batidas. */
  d: number;
  /** Semitons acima de Lá 220 (pode ser negativo). */
  n: number;
  /** Voz: melodia, baixo, acorde, bumbo, caixa, chimbal, triangulo. */
  v: 'mel' | 'baixo' | 'acorde' | 'bumbo' | 'caixa' | 'chimbal' | 'triangulo';
  vel: number;
}

const ESCALAS: Record<Genero, number[]> = {
  // mixolídio (o "nordestino" do baião), maior, menor harmônica...
  forro: [0, 2, 4, 5, 7, 9, 10],
  brega: [0, 2, 4, 5, 7, 9, 11],
  axe: [0, 2, 4, 5, 7, 9, 11],
  samba: [0, 2, 4, 5, 7, 9, 11],
  piseiro: [0, 2, 3, 5, 7, 8, 10],
  arrocha: [0, 2, 3, 5, 7, 8, 11],
};

/** Progressões (graus da escala, um acorde por compasso). */
const PROGRESSOES: Record<Genero, number[]> = {
  forro: [0, 3, 4, 0],
  brega: [0, 5, 3, 4],
  axe: [0, 4, 5, 3],
  samba: [1, 4, 0, 5],
  piseiro: [0, 5, 2, 6],
  arrocha: [0, 3, 5, 4],
};

function grau(escala: number[], g: number): number {
  const oit = Math.floor(g / 7);
  return escala[((g % 7) + 7) % 7] + oit * 12;
}

/**
 * Compõe um compasso (4 batidas) da música: o mesmo número de compasso dá sempre as mesmas notas.
 * Estrutura AABA de 8 compassos; a melodia de cada frase vem da semente.
 */
export function compasso(m: Musica, k: number): Nota[] {
  const esc = ESCALAS[m.genero];
  const prog = PROGRESSOES[m.genero];
  const notas: Nota[] = [];
  const t0 = k * 4;
  const acorde = prog[k % prog.length];
  const raiz = grau(esc, acorde) + m.tom - 12;
  const secao = Math.floor(k / 8) % 4 === 2 ? 1 : 0; // parte B
  const r = mulberry32(m.seed * 1000 + secao * 97 + (k % 8));

  // percussão por gênero
  const bater = (t: number, v: Nota['v'], vel: number) => notas.push({ t: t0 + t, d: 0.1, n: 0, v, vel });
  switch (m.genero) {
    case 'forro':
      // zabumba: 1 e o "e" do 2; triângulo em todas as colcheias com acento no contratempo
      for (const t of [0, 1.5, 2, 3.5]) bater(t, 'bumbo', t % 2 === 0 ? 1 : 0.7);
      for (let t = 0; t < 4; t += 0.5) bater(t, 'triangulo', t % 1 ? 0.8 : 0.4);
      bater(1, 'caixa', 0.35);
      bater(3, 'caixa', 0.35);
      break;
    case 'axe':
      for (const t of [0, 1, 2, 3]) bater(t, 'bumbo', 0.9);
      for (const t of [1, 3]) bater(t, 'caixa', 0.8);
      for (let t = 0.5; t < 4; t += 1) bater(t, 'chimbal', 0.6);
      bater(2.75, 'caixa', 0.4);
      break;
    case 'samba':
      bater(1, 'bumbo', 1);
      bater(3, 'bumbo', 1);
      for (const t of [0, 0.75, 1.5, 2, 2.5, 3.25]) bater(t, 'caixa', 0.45);
      for (let t = 0; t < 4; t += 0.25) bater(t, 'chimbal', t % 1 ? 0.3 : 0.5);
      break;
    case 'piseiro':
      for (const t of [0, 1, 2, 3]) bater(t, 'bumbo', 1);
      for (let t = 0.5; t < 4; t += 1) bater(t, 'chimbal', 0.8);
      for (const t of [1, 3]) bater(t, 'caixa', 0.6);
      break;
    case 'brega':
    case 'arrocha':
      bater(0, 'bumbo', 0.9);
      bater(2.5, 'bumbo', 0.6);
      bater(1, 'caixa', 0.5);
      bater(3, 'caixa', 0.5);
      for (let t = 0; t < 4; t += 0.5) bater(t, 'chimbal', 0.3);
      break;
  }

  // baixo
  const baixoPadrao = m.genero === 'forro' ? [0, 1.5, 2, 3.5] : m.genero === 'samba' ? [0, 1, 2, 3] : m.genero === 'arrocha' || m.genero === 'brega' ? [0, 2, 3] : [0, 0.5, 1.5, 2, 2.5, 3.5];
  baixoPadrao.forEach((t, i) => notas.push({ t: t0 + t, d: 0.45, n: raiz - 12 + (i % 2 === 1 && m.genero !== 'arrocha' ? 7 : 0), v: 'baixo', vel: 0.8 }));

  // acorde (tríade da escala sobre o grau)
  const tri = [grau(esc, acorde), grau(esc, acorde + 2), grau(esc, acorde + 4)].map((n) => n + m.tom);
  const golpes = m.genero === 'brega' || m.genero === 'arrocha' ? [0, 2] : m.genero === 'samba' ? [0.5, 1.75, 2.5, 3.5] : [0.5, 1.5, 2.5, 3.5];
  for (const t of golpes) for (const n of tri) notas.push({ t: t0 + t, d: m.genero === 'arrocha' || m.genero === 'brega' ? 1.8 : 0.3, n, v: 'acorde', vel: 0.35 });

  // melodia: passos pequenos na escala, ritmo sorteado, termina perto da tônica
  const ritmos = [
    [0, 0.5, 1, 1.5, 2, 3],
    [0, 1, 1.5, 2.5, 3],
    [0, 0.75, 1.5, 2, 2.5, 3.5],
    [0.5, 1, 2, 2.5, 3],
  ];
  const ritmo = ritmos[Math.floor(r() * ritmos.length)];
  let g = acorde + 7 + Math.floor(r() * 3) - 1;
  ritmo.forEach((t, i) => {
    const prox = ritmo[i + 1] ?? 4;
    g += Math.floor(r() * 5) - 2;
    g = Math.max(4, Math.min(13, g));
    if (k % 8 === 7 && i === ritmo.length - 1) g = 7; // fim da frase na tônica
    notas.push({ t: t0 + t, d: Math.max(0.2, (prox - t) * 0.9), n: grau(esc, g) + m.tom, v: 'mel', vel: 0.7 + r() * 0.3 });
  });
  return notas;
}

/** Frequência (Hz) de um número de semitons acima de Lá 220. */
export const freq = (n: number): number => 220 * Math.pow(2, n / 12);
