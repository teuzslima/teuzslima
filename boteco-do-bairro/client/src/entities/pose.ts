import * as THREE from 'three';
import type { EmoteRede } from '@boteco/shared';

/**
 * Esqueleto do boneco chibi e animação procedural.
 * Cada parte é um corpo rígido com origem no próprio centro, pendurado num "pivô" (junta).
 * Espaço da raiz: pés em y=0, frente = +Z, esquerda do boneco = +X.
 */
export type Parte = 'tronco' | 'cabeca' | 'bracoE' | 'bracoD' | 'pernaE' | 'pernaD';
export const PARTES_LISTA: Parte[] = ['tronco', 'cabeca', 'bracoE', 'bracoD', 'pernaE', 'pernaD'];

export interface DefParte {
  /** Ponto da junta, em pé, no espaço da raiz. */
  pivo: THREE.Vector3;
  /** Centro da parte relativo ao pivô (pose de descanso). */
  offset: THREE.Vector3;
  raio: number;
  /** Meia-altura do cilindro da cápsula; 0 = esfera. */
  meiaAltura: number;
  massa: number;
  /** Partes do tronco para cima giram junto com o tronco. */
  seguraTronco: boolean;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export const PARTES: Record<Parte, DefParte> = {
  tronco: { pivo: v(0, 0.5, 0), offset: v(0, 0.28, 0), raio: 0.25, meiaAltura: 0.08, massa: 12, seguraTronco: false },
  cabeca: { pivo: v(0, 1.08, 0), offset: v(0, 0.3, 0), raio: 0.34, meiaAltura: 0, massa: 4, seguraTronco: true },
  bracoE: { pivo: v(0.3, 0.98, 0), offset: v(0, -0.2, 0), raio: 0.075, meiaAltura: 0.13, massa: 1.5, seguraTronco: true },
  bracoD: { pivo: v(-0.3, 0.98, 0), offset: v(0, -0.2, 0), raio: 0.075, meiaAltura: 0.13, massa: 1.5, seguraTronco: true },
  pernaE: { pivo: v(0.12, 0.5, 0), offset: v(0, -0.25, 0), raio: 0.095, meiaAltura: 0.155, massa: 3, seguraTronco: false },
  pernaD: { pivo: v(-0.12, 0.5, 0), offset: v(0, -0.25, 0), raio: 0.095, meiaAltura: 0.155, massa: 3, seguraTronco: false },
};

export type Emote = EmoteRede;

export interface ParamsPose {
  /** Fase do ciclo de passada (rad). */
  fase: number;
  /** 0 = parado, 1 = andando a toda. */
  andar: number;
  /** 0..1, quanto está correndo. */
  correr: number;
  noAr: boolean;
  emote: Emote;
  /** Tempo corrido (s), para animações em loop. */
  t: number;
  /** 0..1, braços para frente no empurrão. */
  empurrao: number;
  /** Balanço lateral extra (rad), "andar meio torto". */
  balanco: number;
  /** 0..1: mão direita levando o cigarro à boca. */
  fumar?: number;
  /** 0..1: as duas mãos na frente, enrolando a seda. */
  enrolar?: number;
  /** 0..1: acesso de tosse (curva o corpo). */
  tosse?: number;
  /** 0..1: levando a bebida/comida à boca (cabeça vai para trás). */
  beber?: number;
  /** 0..1: segurando alguém nas costas (braços para trás e corpo curvado). */
  carregar?: number;
}

export interface Transf {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
}
export type Pose = Record<Parte, Transf>;

export function novaPose(): Pose {
  const p = {} as Pose;
  for (const k of PARTES_LISTA) p[k] = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
  return p;
}

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const Q_DEITAR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const DESLOCA_DEITAR = new THREE.Vector3(0, 0.26, 0.55);

/** Calcula a pose animada (espaço da raiz). Escreve em `out` para não alocar por frame. */
export function poseAnimada(p: ParamsPose, out: Pose = novaPose()): Pose {
  const s = Math.sin(p.fase);
  const passo = p.andar * (0.55 + 0.35 * p.correr);
  let bob = Math.abs(Math.sin(p.fase)) * 0.055 * p.andar;
  let inclinaX = 0.06 * p.andar + 0.14 * p.correr;
  let rolaZ = s * 0.07 * p.andar + p.balanco;
  let cabecaZ = -rolaZ * 0.5;
  let cabecaX = -inclinaX * 0.6;

  let pernaE = -s * passo;
  let pernaD = s * passo;
  let bracoEX = s * passo * 0.9;
  let bracoDX = -s * passo * 0.9;
  let bracoEZ = 0.12 + 0.04 * Math.sin(p.t * 1.7);
  let bracoDZ = -0.12 - 0.04 * Math.sin(p.t * 1.7);
  let baixar = 0;
  let deitado = false;

  if (p.noAr) {
    pernaE = -0.45;
    pernaD = 0.3;
    bracoEZ = 1.0 + Math.sin(p.t * 22) * 0.25;
    bracoDZ = -1.0 - Math.cos(p.t * 22) * 0.25;
  } else if (p.emote === 'acenar') {
    bracoDZ = -2.6 + Math.sin(p.t * 11) * 0.35;
    bracoDX = 0;
    cabecaZ += 0.12;
  } else if (p.emote === 'dancar') {
    const b = p.t * 8;
    bob = Math.abs(Math.sin(b)) * 0.09;
    rolaZ = Math.sin(b / 2) * 0.16;
    cabecaZ = Math.sin(b / 2 + 0.6) * 0.25;
    bracoEZ = 2.2 + Math.sin(b) * 0.45;
    bracoDZ = -2.2 + Math.sin(b) * 0.45;
    bracoEX = bracoDX = 0;
    pernaE = Math.max(0, Math.sin(b / 2)) * -0.5;
    pernaD = Math.max(0, -Math.sin(b / 2)) * -0.5;
  } else if (p.emote === 'brindar') {
    // garrafa erguida para o centro, com um "tim" no ritmo
    const tim = Math.max(0, Math.sin(p.t * 5)) * 0.25;
    bracoDX = -1.75 - tim;
    bracoDZ = 0.4;
    bracoEZ = 0.25;
    bracoEX = -0.2;
    cabecaX -= 0.1;
  } else if (p.emote === 'sentar') {
    baixar = 0.38;
    bob = 0;
    rolaZ = p.balanco * 0.5;
    inclinaX = -0.12;
    pernaE = pernaD = -1.45;
    bracoEX = bracoDX = 0.55;
    bracoEZ = 0.35;
    bracoDZ = -0.35;
    cabecaZ = Math.sin(p.t * 0.9) * 0.08;
    cabecaX = 0.05;
  } else if (p.emote === 'deitar') {
    deitado = true;
    bob = 0;
    rolaZ = 0;
    inclinaX = 0;
    bracoEX = bracoDX = -2.9;
    bracoEZ = 0.35;
    bracoDZ = -0.35;
    pernaE = 0;
    pernaD = -0.18;
    cabecaX = 0.15 + Math.sin(p.t * 0.6) * 0.05;
    cabecaZ = 0;
  }

  if (p.empurrao > 0) {
    bracoEX = THREE.MathUtils.lerp(bracoEX, -1.55, p.empurrao);
    bracoDX = THREE.MathUtils.lerp(bracoDX, -1.55, p.empurrao);
    bracoEZ = THREE.MathUtils.lerp(bracoEZ, 0.05, p.empurrao);
    bracoDZ = THREE.MathUtils.lerp(bracoDZ, -0.05, p.empurrao);
    inclinaX += 0.2 * p.empurrao;
  }

  const fumar = p.fumar ?? 0;
  if (fumar > 0) {
    bracoDX = THREE.MathUtils.lerp(bracoDX, -2.3, fumar);
    bracoDZ = THREE.MathUtils.lerp(bracoDZ, 0.5, fumar);
    cabecaX -= 0.12 * fumar;
  }
  const enrolar = p.enrolar ?? 0;
  if (enrolar > 0) {
    const mexe = Math.sin(p.t * 14) * 0.12;
    bracoEX = THREE.MathUtils.lerp(bracoEX, -1.25 + mexe, enrolar);
    bracoDX = THREE.MathUtils.lerp(bracoDX, -1.25 - mexe, enrolar);
    bracoEZ = THREE.MathUtils.lerp(bracoEZ, -0.45, enrolar);
    bracoDZ = THREE.MathUtils.lerp(bracoDZ, 0.45, enrolar);
    cabecaX += 0.35 * enrolar;
    inclinaX += 0.08 * enrolar;
  }
  const beber = p.beber ?? 0;
  if (beber > 0) {
    bracoDX = THREE.MathUtils.lerp(bracoDX, -2.55, beber);
    bracoDZ = THREE.MathUtils.lerp(bracoDZ, 0.35, beber);
    cabecaX -= 0.4 * beber;
  }
  const carregar = p.carregar ?? 0;
  if (carregar > 0) {
    bracoEX = THREE.MathUtils.lerp(bracoEX, -2.7, carregar);
    bracoDX = THREE.MathUtils.lerp(bracoDX, -2.7, carregar);
    bracoEZ = THREE.MathUtils.lerp(bracoEZ, 0.6, carregar);
    bracoDZ = THREE.MathUtils.lerp(bracoDZ, -0.6, carregar);
    inclinaX += 0.3 * carregar;
    cabecaX -= 0.2 * carregar;
  }
  const tosse = p.tosse ?? 0;
  if (tosse > 0) {
    const sac = Math.abs(Math.sin(p.t * 18)) * tosse;
    inclinaX += 0.35 * sac;
    cabecaX += 0.25 * sac;
    bracoEX = THREE.MathUtils.lerp(bracoEX, -0.9, tosse * 0.6);
  }

  const qTronco = new THREE.Quaternion().setFromEuler(_e.set(inclinaX, 0, rolaZ));
  const pivoTronco = PARTES.tronco.pivo;

  const colocar = (parte: Parte, rx: number, ry: number, rz: number) => {
    const d = PARTES[parte];
    const o = out[parte];
    _q.setFromEuler(_e.set(rx, ry, rz));
    if (parte === 'tronco') {
      o.quat.copy(qTronco);
      o.pos.copy(d.offset).applyQuaternion(qTronco).add(pivoTronco);
    } else if (d.seguraTronco) {
      o.quat.copy(qTronco).multiply(_q);
      o.pos.copy(d.pivo).sub(pivoTronco).applyQuaternion(qTronco).add(pivoTronco);
      o.pos.add(_v.copy(d.offset).applyQuaternion(o.quat));
    } else {
      o.quat.copy(_q);
      o.pos.copy(d.pivo).add(_v.copy(d.offset).applyQuaternion(_q));
    }
    if (parte !== 'pernaE' && parte !== 'pernaD') o.pos.y += bob;
  };

  colocar('tronco', 0, 0, 0);
  colocar('cabeca', cabecaX, 0, cabecaZ);
  colocar('bracoE', bracoEX, 0, bracoEZ);
  colocar('bracoD', bracoDX, 0, bracoDZ);
  colocar('pernaE', pernaE, 0, 0);
  colocar('pernaD', pernaD, 0, 0);
  if (baixar > 0) for (const k of PARTES_LISTA) out[k].pos.y -= baixar;
  if (deitado) {
    // deita de costas: gira tudo -90° em X (a cabeça vai para trás) e apoia no chão
    for (const k of PARTES_LISTA) {
      const o = out[k];
      o.pos.applyQuaternion(Q_DEITAR).add(DESLOCA_DEITAR);
      o.quat.premultiply(Q_DEITAR);
    }
  }
  return out;
}

/**
 * Âncoras da junta entre o tronco e uma parte, nos espaços locais de cada corpo
 * (definidas na pose de descanso, sem rotação).
 */
export function ancoras(parte: Exclude<Parte, 'tronco'>): { noTronco: THREE.Vector3; naParte: THREE.Vector3 } {
  const d = PARTES[parte];
  const centroTronco = PARTES.tronco.pivo.clone().add(PARTES.tronco.offset);
  return { noTronco: d.pivo.clone().sub(centroTronco), naParte: d.offset.clone().negate() };
}

/** Pose de descanso (parado, sem emote). */
export function poseParado(): Pose {
  return poseAnimada({ fase: 0, andar: 0, correr: 0, noAr: false, emote: 'nenhum', t: 0, empurrao: 0, balanco: 0 });
}
