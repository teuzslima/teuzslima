/**
 * Sinuca (M4): física 2D determinística + regras de bola 8 simplificada.
 * Roda igual no servidor (autoridade) e no cliente (treino sozinho).
 * Coordenadas da mesa: x ao longo do comprimento (−C/2..C/2), z na largura (−L/2..L/2), em metros.
 * Só usa soma, multiplicação, divisão e Math.sqrt: o mesmo resultado em qualquer máquina.
 */

export const MESA = {
  /** Área de jogo (dentro das tabelas). */
  comp: 2.24,
  larg: 1.12,
  raio: 0.028,
  /** Raio de captura das caçapas (centro da bola a esta distância do centro da caçapa cai). */
  cacapa: 0.062,
  /** Velocidade da branca com força 1 (m/s). */
  vMax: 5.2,
  /** Desaceleração do pano (m/s²). */
  atrito: 0.42,
  /** Restituição bola×bola e bola×tabela. */
  restBola: 0.95,
  restTabela: 0.78,
  /** Passo da simulação e quadros por segundo da trajetória enviada. */
  dt: 1 / 240,
  qps: 20,
  /** Uma tacada nunca simula mais que isto (s). */
  maxT: 20,
} as const;

/** Mesas do bairro: centro no mundo (a mesa fica alinhada com o eixo X). */
export const MESAS_SINUCA = {
  bar: { nome: 'Sinuca do Sêo Zé', x: 18.5, z: -15.2 },
  xe: { nome: 'Sinuca do Xê', x: 31.4, z: -11.4 },
} as const;
export type MesaId = keyof typeof MESAS_SINUCA;
export const IDS_MESAS = Object.keys(MESAS_SINUCA) as MesaId[];
/** Folga em volta da mesa para interagir (m, multiplicada por 0,4 de cada lado). */
export const ALCANCE_MESA = 2.4;

export function mesaPerto(x: number, z: number): MesaId | null {
  for (const id of IDS_MESAS) {
    const m = MESAS_SINUCA[id];
    if (Math.abs(x - m.x) < 1.3 + ALCANCE_MESA * 0.4 && Math.abs(z - m.z) < 0.75 + ALCANCE_MESA * 0.4) return id;
  }
  return null;
}

/** Apostas possíveis (centavos de B$, dinheiro de mentirinha). 0 = amistoso. */
export const APOSTAS = [0, 500, 1000, 2000, 5000] as const;

export const CACAPAS: readonly [number, number][] = [
  [-MESA.comp / 2 - 0.012, -MESA.larg / 2 - 0.012],
  [0, -MESA.larg / 2 - 0.02],
  [MESA.comp / 2 + 0.012, -MESA.larg / 2 - 0.012],
  [-MESA.comp / 2 - 0.012, MESA.larg / 2 + 0.012],
  [0, MESA.larg / 2 + 0.02],
  [MESA.comp / 2 + 0.012, MESA.larg / 2 + 0.012],
];

/** Marca da branca (cabeceira) e do pé (ápice do triângulo). */
export const MARCA_CABECEIRA: [number, number] = [-MESA.comp / 4, 0];
export const MARCA_PE: [number, number] = [MESA.comp / 4, 0];

/** Posições das 16 bolas (0 = branca, 1–7 lisas, 8 preta, 9–15 listradas). null = caiu. */
export type Bolas = ([number, number] | null)[];

export type Grupo = 'lisas' | 'listradas';
export const grupoDa = (n: number): Grupo | null => (n >= 1 && n <= 7 ? 'lisas' : n >= 9 && n <= 15 ? 'listradas' : null);
const outro = (g: Grupo): Grupo => (g === 'lisas' ? 'listradas' : 'lisas');

/** PRNG pequeno e determinístico. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Arruma o triângulo: 8 no meio, uma lisa e uma listrada nos cantos de trás, o resto sorteado pela semente. */
export function arrumar(seed: number): Bolas {
  const b: Bolas = new Array(16).fill(null);
  b[0] = [MARCA_CABECEIRA[0], MARCA_CABECEIRA[1]];
  const d = MESA.raio * 2 + 0.0004;
  const lin = d * Math.sqrt(3) / 2;
  // posições: fila k (0..4) tem k+1 bolas
  const pos: [number, number][] = [];
  for (let k = 0; k < 5; k++) for (let i = 0; i <= k; i++) pos.push([MARCA_PE[0] + k * lin, (i - k / 2) * d]);
  const r = mulberry32(seed);
  const resto = [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15];
  for (let i = resto.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [resto[i], resto[j]] = [resto[j], resto[i]];
  }
  // cantos de trás (índices 10 e 14): uma de cada grupo
  const lisa = resto.findIndex((n) => n < 8);
  const lis = resto.splice(lisa, 1)[0];
  const listra = resto.splice(resto.findIndex((n) => n > 8), 1)[0];
  const ordem: number[] = [];
  let k = 0;
  for (let i = 0; i < 15; i++) {
    if (i === 4) ordem.push(8);
    else if (i === 10) ordem.push(r() < 0.5 ? lis : listra);
    else if (i === 14) ordem.push(ordem.includes(lis) ? listra : lis);
    else ordem.push(resto[k++]);
  }
  ordem.forEach((n, i) => (b[n] = [pos[i][0], pos[i][1]]));
  return b;
}

export interface EventoSinuca {
  /** Índice do quadro da trajetória. */
  q: number;
  tipo: 'bola' | 'tabela' | 'cacapa';
  /** Intensidade 0..1 (para o volume). */
  f: number;
}

export interface ResultadoTacada {
  final: Bolas;
  /** Primeira bola que a branca tocou (null = nenhuma). */
  primeira: number | null;
  /** Bolas que caíram, na ordem. */
  caidas: number[];
  /** Trajetória: um quadro a cada 1/qps s, 32 números (x,z em mm; caída = 9999). */
  quadros: number[][];
  eventos: EventoSinuca[];
  duracao: number;
}

const FORA = 9999;

function quadro(p: number[], vivo: boolean[]): number[] {
  const q = new Array(32);
  for (let i = 0; i < 16; i++) {
    q[2 * i] = vivo[i] ? Math.round(p[2 * i] * 1000) : FORA;
    q[2 * i + 1] = vivo[i] ? Math.round(p[2 * i + 1] * 1000) : FORA;
  }
  return q;
}

/** Lê um quadro da trajetória de volta em posições (null = caiu). */
export function lerQuadro(q: readonly number[]): Bolas {
  const b: Bolas = [];
  for (let i = 0; i < 16; i++) b.push(q[2 * i] === FORA ? null : [q[2 * i] / 1000, q[2 * i + 1] / 1000]);
  return b;
}

/**
 * Simula uma tacada: branca sai na direção `ang` (rad, no plano x/z da mesa) com `forca` (0..1).
 * Determinística para as mesmas entradas.
 */
export function simular(bolas: Bolas, ang: number, forca: number): ResultadoTacada {
  const R = MESA.raio;
  const D2 = 4 * R * R;
  const hx = MESA.comp / 2 - R;
  const hz = MESA.larg / 2 - R;
  const p: number[] = new Array(32).fill(0);
  const v: number[] = new Array(32).fill(0);
  const vivo: boolean[] = [];
  for (let i = 0; i < 16; i++) {
    const b = bolas[i];
    vivo.push(!!b);
    if (b) {
      p[2 * i] = b[0];
      p[2 * i + 1] = b[1];
    }
  }
  const f = Math.min(1, Math.max(0.02, forca));
  v[0] = Math.cos(ang) * f * MESA.vMax;
  v[1] = Math.sin(ang) * f * MESA.vMax;

  const quadros: number[][] = [quadro(p, vivo)];
  const eventos: EventoSinuca[] = [];
  const caidas: number[] = [];
  let primeira: number | null = null;
  const passosPorQuadro = Math.round(1 / MESA.dt / MESA.qps);
  const maxPassos = Math.round(MESA.maxT / MESA.dt);
  const desac = MESA.atrito * MESA.dt;
  let ultimoEvento = -1;
  const evento = (tipo: EventoSinuca['tipo'], forcaEv: number) => {
    const q = quadros.length;
    // no máximo um evento de cada tipo por quadro (som)
    if (eventos.length && ultimoEvento === q && eventos[eventos.length - 1].tipo === tipo) return;
    eventos.push({ q, tipo, f: Math.min(1, Math.round(forcaEv * 100) / 100) });
    ultimoEvento = q;
  };

  let passo = 0;
  for (; passo < maxPassos; passo++) {
    let algumMovendo = false;
    // move e aplica atrito
    for (let i = 0; i < 16; i++) {
      if (!vivo[i]) continue;
      const vx = v[2 * i];
      const vz = v[2 * i + 1];
      const s = Math.sqrt(vx * vx + vz * vz);
      if (s === 0) continue;
      if (s <= desac) {
        v[2 * i] = v[2 * i + 1] = 0;
        continue;
      }
      const k = (s - desac) / s;
      v[2 * i] = vx * k;
      v[2 * i + 1] = vz * k;
      p[2 * i] += v[2 * i] * MESA.dt;
      p[2 * i + 1] += v[2 * i + 1] * MESA.dt;
      algumMovendo = true;
    }
    // caçapas
    for (let i = 0; i < 16; i++) {
      if (!vivo[i]) continue;
      for (const c of CACAPAS) {
        const dx = p[2 * i] - c[0];
        const dz = p[2 * i + 1] - c[1];
        if (dx * dx + dz * dz < MESA.cacapa * MESA.cacapa) {
          vivo[i] = false;
          v[2 * i] = v[2 * i + 1] = 0;
          caidas.push(i);
          evento('cacapa', 0.8);
          break;
        }
      }
    }
    // tabelas (perto da boca da caçapa a tabela "some" para a bola poder entrar)
    for (let i = 0; i < 16; i++) {
      if (!vivo[i]) continue;
      const x = p[2 * i];
      const z = p[2 * i + 1];
      const pertoCanto = Math.abs(x) > hx - 0.05 && Math.abs(z) > hz - 0.05;
      const pertoMeio = Math.abs(x) < MESA.cacapa * 0.9;
      if (Math.abs(x) > hx && !pertoCanto) {
        p[2 * i] = Math.sign(x) * (2 * hx - Math.abs(x));
        evento('tabela', Math.abs(v[2 * i]) / MESA.vMax);
        v[2 * i] = -v[2 * i] * MESA.restTabela;
        v[2 * i + 1] *= 0.96;
      }
      if (Math.abs(z) > hz && !pertoCanto && !pertoMeio) {
        p[2 * i + 1] = Math.sign(z) * (2 * hz - Math.abs(z));
        evento('tabela', Math.abs(v[2 * i + 1]) / MESA.vMax);
        v[2 * i + 1] = -v[2 * i + 1] * MESA.restTabela;
        v[2 * i] *= 0.96;
      }
      // bola que passou pela boca sem cair (raspão): devolve para dentro
      const lim = MESA.larg / 2 + 0.03;
      const limx = MESA.comp / 2 + 0.03;
      if (Math.abs(p[2 * i + 1]) > lim) {
        p[2 * i + 1] = Math.sign(p[2 * i + 1]) * hz;
        v[2 * i + 1] = -v[2 * i + 1] * MESA.restTabela;
      }
      if (Math.abs(p[2 * i]) > limx) {
        p[2 * i] = Math.sign(p[2 * i]) * hx;
        v[2 * i] = -v[2 * i] * MESA.restTabela;
      }
    }
    // bola × bola
    for (let i = 0; i < 16; i++) {
      if (!vivo[i]) continue;
      for (let j = i + 1; j < 16; j++) {
        if (!vivo[j]) continue;
        const dx = p[2 * j] - p[2 * i];
        const dz = p[2 * j + 1] - p[2 * i + 1];
        const d2 = dx * dx + dz * dz;
        if (d2 >= D2 || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const nz = dz / d;
        // separa
        const sobra = (2 * R - d) / 2;
        p[2 * i] -= nx * sobra;
        p[2 * i + 1] -= nz * sobra;
        p[2 * j] += nx * sobra;
        p[2 * j + 1] += nz * sobra;
        // velocidade relativa na normal
        const rv = (v[2 * i] - v[2 * j]) * nx + (v[2 * i + 1] - v[2 * j + 1]) * nz;
        if (rv <= 0) continue;
        const imp = (rv * (1 + MESA.restBola)) / 2;
        v[2 * i] -= imp * nx;
        v[2 * i + 1] -= imp * nz;
        v[2 * j] += imp * nx;
        v[2 * j + 1] += imp * nz;
        if (primeira === null && (i === 0 || j === 0)) primeira = i === 0 ? j : i;
        evento('bola', rv / MESA.vMax);
      }
    }
    if ((passo + 1) % passosPorQuadro === 0) quadros.push(quadro(p, vivo));
    if (!algumMovendo) break;
  }
  // zera velocidades que sobraram (tacada longa demais) e fecha com o quadro final
  const ultimo = quadro(p, vivo);
  const penultimo = quadros[quadros.length - 1];
  if (ultimo.some((n, k) => n !== penultimo[k])) quadros.push(ultimo);
  const final: Bolas = [];
  for (let i = 0; i < 16; i++) final.push(vivo[i] ? [Math.round(p[2 * i] * 1e4) / 1e4, Math.round(p[2 * i + 1] * 1e4) / 1e4] : null);
  return { final, primeira, caidas, quadros, eventos, duracao: (quadros.length - 1) / MESA.qps };
}

// ───────────────────────────── regras: bola 8 simplificada ─────────────────────────────

export interface Partida {
  bolas: Bolas;
  /** De quem é a vez: 0 ou 1. */
  vez: 0 | 1;
  /** Grupo de cada jogador (null = mesa aberta). */
  grupos: [Grupo | null, Grupo | null];
  /** Próxima tacada pode posicionar a branca. */
  bolaNaMao: boolean;
  /** Ainda é a abertura (primeira tacada). */
  abertura: boolean;
  vencedor: 0 | 1 | null;
  /** Frase do que aconteceu na última tacada. */
  lance: string;
  tacadas: number;
}

export function novaPartida(seed: number, quemAbre: 0 | 1 = 0): Partida {
  return { bolas: arrumar(seed), vez: quemAbre, grupos: [null, null], bolaNaMao: true, abertura: true, vencedor: null, lance: 'Abertura!', tacadas: 0 };
}

/** Bolas do grupo ainda na mesa. */
export function restantes(bolas: Bolas, g: Grupo): number {
  let n = 0;
  for (let i = 1; i < 16; i++) if (bolas[i] && grupoDa(i) === g) n++;
  return n;
}

/** Posição livre para a branca? (dentro da mesa e sem encostar em outra bola) */
export function brancaValida(bolas: Bolas, x: number, z: number): boolean {
  const R = MESA.raio;
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  if (Math.abs(x) > MESA.comp / 2 - R || Math.abs(z) > MESA.larg / 2 - R) return false;
  for (let i = 1; i < 16; i++) {
    const b = bolas[i];
    if (b && (b[0] - x) ** 2 + (b[1] - z) ** 2 < (2 * R + 0.002) ** 2) return false;
  }
  return true;
}

/** Acha um lugar livre perto de (x,z) (para recolocar a branca ou a 8). */
export function lugarLivre(bolas: Bolas, x: number, z: number, ignorar = -1): [number, number] {
  const ok = (a: number, b: number) => {
    const R = MESA.raio;
    if (Math.abs(a) > MESA.comp / 2 - R || Math.abs(b) > MESA.larg / 2 - R) return false;
    for (let i = 0; i < 16; i++) {
      if (i === ignorar) continue;
      const p = bolas[i];
      if (p && (p[0] - a) ** 2 + (p[1] - b) ** 2 < (2 * R + 0.002) ** 2) return false;
    }
    return true;
  };
  for (let k = 0; k < 60; k++) {
    const a = x - k * 0.02;
    if (ok(a, z)) return [a, z];
    const c = x + k * 0.02;
    if (ok(c, z)) return [c, z];
  }
  return [x, z];
}

/**
 * Aplica o resultado de uma tacada às regras. Devolve a partida nova (não muda a antiga).
 * Regras simplificadas:
 * - Falta: branca caiu, não tocou em nada, ou tocou primeiro em bola que não é do seu grupo (a 8 só quando o grupo acabou).
 *   Na falta, a vez passa e o outro joga com a bola na mão.
 * - O grupo é definido pela primeira bola encaçapada depois da abertura, sem falta.
 * - Continua jogando quem encaçapa bola do próprio grupo (mesa aberta: qualquer uma) sem falta.
 * - A 8: ganha quem encaçapa depois de limpar o grupo, sem falta. Antes disso (ou com falta), perde.
 *   Na abertura a 8 volta para a marca do pé.
 */
export function julgar(antes: Partida, r: ResultadoTacada, nomes: [string, string] = ['Jogador 1', 'Jogador 2']): Partida {
  const p: Partida = { ...antes, bolas: r.final.map((b) => (b ? [b[0], b[1]] : null)), grupos: [antes.grupos[0], antes.grupos[1]], abertura: false, bolaNaMao: false, tacadas: antes.tacadas + 1 };
  const eu = antes.vez;
  const ele = (1 - eu) as 0 | 1;
  const meu = antes.grupos[eu];
  const nome = nomes[eu];
  const caiuBranca = r.caidas.includes(0);
  const caiu8 = r.caidas.includes(8);
  const objetos = r.caidas.filter((n) => n !== 0 && n !== 8);

  // grupo limpo antes desta tacada?
  const limpoAntes = meu !== null && restantes(antes.bolas, meu) === 0;
  let falta = '';
  if (caiuBranca) falta = 'a branca caiu';
  else if (r.primeira === null) falta = 'não tocou em nenhuma bola';
  else if (meu && !limpoAntes && grupoDa(r.primeira) !== meu) falta = `tocou primeiro na ${r.primeira}`;
  else if (meu && limpoAntes && r.primeira !== 8) falta = 'tinha que tocar primeiro na 8';
  else if (!meu && r.primeira === 8 && !antes.abertura) falta = 'tocou primeiro na 8';

  if (caiu8) {
    if (antes.abertura) {
      p.bolas[8] = lugarLivre(p.bolas, MARCA_PE[0], MARCA_PE[1], 8);
    } else {
      const ganhou = !falta && limpoAntes;
      p.vencedor = ganhou ? eu : ele;
      p.lance = ganhou ? `${nome} matou a 8 e ganhou!` : `${nome} derrubou a 8 antes da hora (${falta || 'grupo não acabou'}). Vitória de ${nomes[ele]}!`;
      if (caiuBranca) p.bolas[0] = lugarLivre(p.bolas, MARCA_CABECEIRA[0], MARCA_CABECEIRA[1], 0);
      return p;
    }
  }

  if (caiuBranca) p.bolas[0] = lugarLivre(p.bolas, MARCA_CABECEIRA[0], MARCA_CABECEIRA[1], 0);

  if (falta) {
    p.vez = ele;
    p.bolaNaMao = true;
    p.lance = `Falta de ${nome}: ${falta}. Bola na mão para ${nomes[ele]}.`;
    return p;
  }

  // define os grupos (não na abertura)
  let continua = false;
  if (!meu && !antes.abertura && objetos.length > 0) {
    const g = grupoDa(objetos[0])!;
    p.grupos[eu] = g;
    p.grupos[ele] = outro(g);
    p.lance = `${nome} fica com as ${g}.`;
    continua = true;
  } else if (!meu) {
    continua = objetos.length > 0;
    p.lance = continua ? `${nome} encaçapou na abertura e continua.` : `${nome} não encaçapou nada.`;
  } else {
    continua = objetos.some((n) => grupoDa(n) === meu);
    p.lance = continua ? `${nome} encaçapou e continua.` : `${nome} errou. Vez de ${nomes[ele]}.`;
  }
  if (!continua) p.vez = ele;
  if (antes.abertura && !continua) p.lance = `Abertura de ${nome}. Vez de ${nomes[ele]}.`;
  return p;
}

/** Valida a tacada que chega do cliente. */
export function validarTacada(x: unknown): { ang: number; forca: number; branca?: [number, number] } | null {
  if (!x || typeof x !== 'object') return null;
  const m = x as Record<string, unknown>;
  if (typeof m.ang !== 'number' || !Number.isFinite(m.ang) || typeof m.forca !== 'number' || !Number.isFinite(m.forca)) return null;
  const forca = Math.min(1, Math.max(0.02, m.forca));
  let branca: [number, number] | undefined;
  if (m.branca !== undefined) {
    const b = m.branca;
    if (!Array.isArray(b) || b.length !== 2 || !b.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
    branca = [b[0], b[1]];
  }
  return { ang: m.ang, forca, branca };
}

/** Prêmio da aposta: o pote inteiro vai para quem ganhou. */
export function pote(aposta: number): number {
  return aposta * 2;
}
