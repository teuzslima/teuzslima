import { ehConsumivel } from './itens';

/**
 * Protocolo cliente ↔ servidor (M2). Regras puras e testáveis; o servidor e o cliente usam as mesmas.
 * Autoridade: o cliente manda no próprio corpo (com validação simples); o servidor arbitra
 * posse de props, empurrões entre jogadores, chat e brinde.
 */

export const SALA = {
  nome: 'bairro',
  maxJogadores: 8,
  /** Envio do próprio movimento (Hz). */
  taxaMovimento: 20,
  /** Envio de props que eu possuo (Hz). */
  taxaProps: 15,
  /** Atraso de interpolação dos outros jogadores (ms). */
  atrasoInterpolacao: 110,
  /** Posse de prop vence se o dono ficar esse tempo sem mandar nada (ms). */
  posseExpira: 1200,
  /** Alcance máximo para um empurrão em outro jogador (m). */
  alcanceEmpurrao: 2.2,
  /** Distância máxima para o tim-tim (m) e janela de tempo entre os dois brindes (ms). */
  alcanceBrinde: 1.8,
  janelaBrinde: 2500,
  /** Alcance para carregar um amigo apagado ou jogar água nele (m). */
  alcanceAjuda: 2.5,
  porta: 2567,
} as const;

export const MSG = {
  mov: 'mov',
  chat: 'chat',
  empurrar: 'empurrar',
  empurrao: 'empurrao',
  propPegar: 'prop_pegar',
  prop: 'prop',
  propSoltar: 'prop_soltar',
  propQuebrar: 'prop_quebrar',
  brinde: 'brinde',
  timtim: 'timtim',
  aviso: 'aviso',
  // M3 — economia e embriaguez (o servidor é a autoridade da carteira e da bolsa)
  comprar: 'comprar',
  usar: 'usar',
  fumar: 'fumar',
  enrolarIni: 'enrolar_ini',
  enrolarFim: 'enrolar_fim',
  cascos: 'cascos',
  rachar: 'rachar',
  pix: 'pix',
  carregar: 'carregar',
  extrato: 'extrato',
  /** servidor → dono: carteira e bolsa atualizadas */
  perfil: 'perfil',
  /** servidor → dono: resposta de uma ação { ok, msg } */
  resp: 'resp',
  /** servidor → todos: algo visível aconteceu { tipo, id, de? } */
  efeito: 'efeito',
  // M4 — sinuca, TV e jukebox
  /** cliente → servidor: { acao: 'desafiar'|'aceitar'|'desistir'|'tacada', mesa, ... } */
  sinuca: 'sinuca',
  /** servidor → todos: trajetória de uma tacada { mesa, seq, quadros, eventos, lance } */
  tacada: 'tacada',
  tv: 'tv',
  juke: 'juke',
  /** cliente → servidor { c }, servidor → cliente { c, s }: acerta o relógio (TV e jukebox) */
  hora: 'hora',
  // Jogos de mesa (truco, dominó, damas)
  /** cliente → servidor: { acao: 'sentar'|'levantar'|'comecar'|'aposta'|'jogar', mesa, lugar?, aposta?, a? } */
  mesa: 'mesa',
  /** servidor → quem está sentado: { mesa, seq, lugar, v } (a visão com a própria mão) */
  mesaVisao: 'mesa_visao',
  // M5
  /** cliente → servidor: { acao: 'ponto'|'pegar'|'mini'|'entregar'|'acalmar'|'acordar'|'fiscalizar'|'vender'|'comprar'|'licenca'|'pedir', ... } */
  trabalho: 'trabalho',
  /** servidor → dono: { emprego, xp, licencaAte, bandeja, mini, ganho, advertencias, bloqueadoAte, agora } */
  trabPerfil: 'trab_perfil',
  /** servidor → quem está de serviço: { emprego, texto } */
  radio: 'radio',
} as const;

export const EMOTES = ['nenhum', 'acenar', 'dancar', 'brindar', 'sentar', 'deitar'] as const;
export type EmoteRede = (typeof EMOTES)[number];
export const FUMANDO = ['', 'cigarro', 'enrolado'] as const;

/** Número de floats da pose do ragdoll: 6 partes × (posição 3 + quaternion 4). */
export const TAM_RAGDOLL = 42;

/** Movimento enviado pelo cliente 20× por segundo. */
export interface MsgMov {
  p: [number, number, number];
  yaw: number;
  andar: number;
  correr: number;
  noAr: boolean;
  emote: EmoteRede;
  fumando: (typeof FUMANDO)[number];
  fumar: number;
  tosse: number;
  /** Mãos no minijogo de enrolar (0..1, peso da pose). */
  enrolar?: number;
  /** O que está nas mãos enrolando: 0 nada, 1 seda aberta, 2 já virou tubo. */
  seda?: number;
  /** Item na mão (consumível) e quanto está levando à boca (0..1). */
  mao?: string;
  beber?: number;
  /** Pose do ragdoll quando caído (TAM_RAGDOLL números) ou ausente quando em pé. */
  rag?: number[];
}

/** Transform de um prop: posição + quaternion. */
export type PoseProp = [number, number, number, number, number, number, number];

const finito = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const LIMITE_MUNDO = 200;

/** Valida e normaliza uma mensagem de movimento; null se vier lixo. */
export function validarMov(x: unknown): MsgMov | null {
  if (!x || typeof x !== 'object') return null;
  const m = x as Record<string, unknown>;
  const p = m.p;
  if (!Array.isArray(p) || p.length !== 3 || !p.every(finito) || p.some((v) => Math.abs(v) > LIMITE_MUNDO)) return null;
  if (!finito(m.yaw) || !finito(m.andar) || !finito(m.correr) || !finito(m.fumar) || !finito(m.tosse)) return null;
  const emote = EMOTES.includes(m.emote as EmoteRede) ? (m.emote as EmoteRede) : 'nenhum';
  const fumando = FUMANDO.includes(m.fumando as '') ? (m.fumando as MsgMov['fumando']) : '';
  let rag: number[] | undefined;
  if (m.rag !== undefined) {
    if (!Array.isArray(m.rag) || m.rag.length !== TAM_RAGDOLL || !m.rag.every(finito) || m.rag.some((v) => Math.abs(v) > LIMITE_MUNDO)) return null;
    rag = m.rag as number[];
  }
  const c01 = (v: number) => Math.min(1, Math.max(0, v));
  return {
    p: [p[0], p[1], p[2]],
    yaw: m.yaw,
    andar: c01(m.andar),
    correr: c01(m.correr),
    noAr: m.noAr === true,
    emote,
    fumando,
    fumar: c01(m.fumar),
    tosse: c01(m.tosse),
    enrolar: finito(m.enrolar) ? c01(m.enrolar) : 0,
    seda: m.seda === 1 || m.seda === 2 ? m.seda : 0,
    mao: ehConsumivel(m.mao) ? m.mao : '',
    beber: finito(m.beber) ? c01(m.beber) : 0,
    rag,
  };
}

/**
 * Movimento plausível? Aceita até `vmax` m/s de deslocamento (com folga para lag e quedas).
 * Saltos maiores (teleporte, respawn) só passam se `teleporteOk`.
 */
export function movimentoPlausivel(de: [number, number, number], para: [number, number, number], dtMs: number, vmax = 22): boolean {
  const dt = Math.max(dtMs, 50) / 1000;
  const d = Math.hypot(para[0] - de[0], para[1] - de[1], para[2] - de[2]);
  return d <= vmax * dt + 1.5;
}

export function validarPoseProp(x: unknown): PoseProp | null {
  if (!Array.isArray(x) || x.length !== 7 || !x.every(finito)) return null;
  if (x.slice(0, 3).some((v) => Math.abs(v) > LIMITE_MUNDO)) return null;
  const n = Math.hypot(x[3], x[4], x[5], x[6]);
  if (n < 0.5 || n > 1.5) return null;
  return [x[0], x[1], x[2], x[3] / n, x[4] / n, x[5] / n, x[6] / n];
}

const CONTROLE = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g;

/** Nome visível: 2–16 caracteres, sem controle; vazio vira "Visitante". */
export function sanitizarNome(x: unknown): string {
  const s = typeof x === 'string' ? x.replace(CONTROLE, '').replace(/\s+/g, ' ').trim().slice(0, 16) : '';
  return s.length >= 2 ? s : 'Visitante';
}

export const CHAT_MAX = 120;

/** Texto do chat: sem controle, espaços colapsados, até CHAT_MAX; null se vazio. */
export function sanitizarChat(x: unknown): string | null {
  if (typeof x !== 'string') return null;
  const s = x.replace(CONTROLE, '').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);
  return s.length > 0 ? s : null;
}

/** Código de sala: letras/números/hífen, 3–24 caracteres, minúsculo. */
export function normalizarSala(x: unknown): string | null {
  if (typeof x !== 'string') return null;
  const s = x.trim().toLowerCase();
  return /^[a-z0-9-]{3,24}$/.test(s) ? s : null;
}

const SILABAS = ['ca', 'ju', 'si', 'ri', 'bo', 'te', 'co', 'ta', 'pi', 'oca', 'mar', 'sol', 'lua', 'tu', 'ba'];

/** Código de sala fácil de falar: "caju-siri-42". */
export function gerarSala(r: () => number = Math.random): string {
  const s = () => SILABAS[Math.floor(r() * SILABAS.length)] + SILABAS[Math.floor(r() * SILABAS.length)];
  return `${s()}-${s()}-${Math.floor(r() * 90) + 10}`;
}

/** Empurrão de jogador em jogador: alcance e direção plausíveis. */
export function empurraoValido(origem: [number, number, number], alvo: [number, number, number], alcance: number = SALA.alcanceEmpurrao): boolean {
  return Math.hypot(alvo[0] - origem[0], alvo[2] - origem[2]) <= alcance && Math.abs(alvo[1] - origem[1]) < 1.5;
}

/**
 * Brinde: quem acabou de brindar faz "tim-tim" com quem brindou perto e há pouco tempo.
 * Devolve os ids dos parceiros.
 */
export function parceirosDeBrinde(
  eu: { id: string; p: [number, number, number]; t: number },
  outros: { id: string; p: [number, number, number]; t: number }[],
  alcance: number = SALA.alcanceBrinde,
  janela: number = SALA.janelaBrinde,
): string[] {
  return outros
    .filter((o) => o.id !== eu.id && Math.abs(eu.t - o.t) <= janela && Math.hypot(o.p[0] - eu.p[0], o.p[2] - eu.p[2]) <= alcance)
    .map((o) => o.id);
}
