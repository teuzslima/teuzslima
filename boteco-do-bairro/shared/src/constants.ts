/** Passo fixo da física (s). */
export const PHYSICS_STEP = 1 / 60;
/** Gravidade do mundo. Um pouco mais forte que a real: bonecos pequenos ficam menos "flutuantes". */
export const GRAVITY = -14;

export const PLAYER = {
  walkSpeed: 3.4,
  runSpeed: 6.2,
  accel: 28,
  jumpSpeed: 6.4,
  gravity: 20,
  /** Velocidade vertical (m/s) ao tocar o chão a partir da qual o boneco cai em ragdoll. */
  fallRagdollSpeed: 12.5,
  /** Velocidade horizontal mínima para tropeçar em objetos. */
  stumbleMinSpeed: 4.5,
  stumbleChance: 0.45,
  /** Massa máxima (kg) de um objeto no chão que faz tropeçar. */
  stumbleMaxMass: 25,
  capsuleRadius: 0.32,
  capsuleHalfHeight: 0.55,
} as const;

/** Grupos de colisão (bits). */
export const GROUP = {
  WORLD: 1 << 0,
  PROP: 1 << 1,
  PLAYER: 1 << 2,
  RAGDOLL: 1 << 3,
  DEBRIS: 1 << 4,
  /** Cenário fino (postes, colunas): colide com tudo, mas não empurra a câmera. */
  FINO: 1 << 5,
  /** Só existe para a câmera (copas de árvore): não colide com nada físico. */
  CAMERA: 1 << 6,
} as const;

/** Monta um InteractionGroups do Rapier: 16 bits de pertencimento + 16 bits de filtro. */
export function groups(membership: number, filter: number): number {
  return ((membership & 0xffff) << 16) | (filter & 0xffff);
}

export const BAIRRO_NOME = 'Bairro Santo Caju';
