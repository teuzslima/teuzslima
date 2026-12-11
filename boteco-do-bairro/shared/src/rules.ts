/** Regras puras do jogo (sem Three/Rapier) para poderem ser testadas e reaproveitadas no servidor. */

export interface V2 {
  x: number;
  z: number;
}

/**
 * Converte o input (frente/lado, de -1 a 1) em direção no mundo, relativa ao yaw da câmera.
 * Convenção: yaw 0 = câmera olhando para -Z. "Frente" = para onde a câmera olha.
 */
export function moveVector(forward: number, right: number, cameraYaw: number): V2 {
  const len = Math.hypot(forward, right);
  if (len < 1e-4) return { x: 0, z: 0 };
  const f = len > 1 ? forward / len : forward;
  const r = len > 1 ? right / len : right;
  const sin = Math.sin(cameraYaw);
  const cos = Math.cos(cameraYaw);
  // frente = (-sin, -cos), direita = (cos, -sin)
  return {
    x: -sin * f + cos * r,
    z: -cos * f - sin * r,
  };
}

/** Aproxima `current` de `target` com no máximo `maxDelta`. */
export function approach(current: number, target: number, maxDelta: number): number {
  if (current < target) return Math.min(current + maxDelta, target);
  return Math.max(current - maxDelta, target);
}

/** Menor diferença entre dois ângulos, em (-PI, PI]. */
export function angleDelta(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

/** Garrafa quebra quando a velocidade muda bruscamente num único passo (impacto). */
export function shouldBreak(prev: { x: number; y: number; z: number }, now: { x: number; y: number; z: number }, threshold = 4.5): boolean {
  return Math.hypot(now.x - prev.x, now.y - prev.y, now.z - prev.z) > threshold;
}

/** Decide se o boneco tropeça ao bater correndo num objeto leve. */
export function shouldStumble(opts: {
  horizontalSpeed: number;
  propMass: number;
  minSpeed: number;
  maxMass: number;
  chance: number;
  rng: () => number;
}): boolean {
  if (opts.horizontalSpeed < opts.minSpeed) return false;
  if (opts.propMass > opts.maxMass || opts.propMass <= 0) return false;
  return opts.rng() < opts.chance;
}

/** Decide se o pouso foi forte demais (cai em ragdoll). */
export function hardLanding(verticalSpeedBeforeLanding: number, limit: number): boolean {
  return verticalSpeedBeforeLanding < -limit;
}

/** Distância da câmera após colisão: recua até o obstáculo, com folga, sem passar do mínimo. */
export function cameraDistance(desired: number, hitDistance: number | null, padding = 0.25, min = 0.6): number {
  if (hitDistance === null) return desired;
  return Math.max(min, Math.min(desired, hitDistance - padding));
}

/** Relógio do jogo: minutos do dia -> "HH:MM". */
export function formatClock(minuteOfDay: number): string {
  const m = ((Math.floor(minuteOfDay) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
