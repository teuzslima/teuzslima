import { describe, expect, it } from 'vitest';
import { angleDelta, approach, cameraDistance, formatClock, hardLanding, moveVector, shouldBreak, shouldStumble } from '../rules';

const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 5);

describe('moveVector', () => {
  it('frente com yaw 0 aponta para -Z', () => {
    const v = moveVector(1, 0, 0);
    close(v.x, 0);
    close(v.z, -1);
  });
  it('direita com yaw 0 aponta para +X', () => {
    const v = moveVector(0, 1, 0);
    close(v.x, 1);
    close(v.z, 0);
  });
  it('gira junto com a câmera (yaw 90° = olhando para -X)', () => {
    const v = moveVector(1, 0, Math.PI / 2);
    close(v.x, -1);
    close(v.z, 0);
  });
  it('diagonal é normalizada', () => {
    const v = moveVector(1, 1, 0.3);
    close(Math.hypot(v.x, v.z), 1);
  });
  it('analógico fraco mantém intensidade', () => {
    const v = moveVector(0.5, 0, 0);
    close(Math.hypot(v.x, v.z), 0.5);
  });
  it('sem input = parado', () => {
    expect(moveVector(0, 0, 1)).toEqual({ x: 0, z: 0 });
  });
});

describe('helpers', () => {
  it('approach não passa do alvo', () => {
    expect(approach(0, 1, 5)).toBe(1);
    expect(approach(3, 1, 0.5)).toBe(2.5);
  });
  it('angleDelta pega o caminho mais curto', () => {
    close(angleDelta(Math.PI - 0.1, -Math.PI + 0.1), 0.2);
    close(angleDelta(0, -0.5), -0.5);
  });
  it('formatClock', () => {
    expect(formatClock(19 * 60 + 5)).toBe('19:05');
    expect(formatClock(1440 + 30)).toBe('00:30');
  });
});

describe('física de comédia', () => {
  it('garrafa quebra só em impacto forte', () => {
    expect(shouldBreak({ x: 0, y: -8, z: 0 }, { x: 0, y: 0, z: 0 })).toBe(true);
    expect(shouldBreak({ x: 1, y: -1, z: 0 }, { x: 0.5, y: 0, z: 0 })).toBe(false);
  });
  it('tropeço depende de velocidade, massa e sorte', () => {
    const base = { minSpeed: 4.5, maxMass: 25, chance: 0.5 };
    expect(shouldStumble({ ...base, horizontalSpeed: 6, propMass: 2, rng: () => 0.1 })).toBe(true);
    expect(shouldStumble({ ...base, horizontalSpeed: 6, propMass: 2, rng: () => 0.9 })).toBe(false);
    expect(shouldStumble({ ...base, horizontalSpeed: 3, propMass: 2, rng: () => 0 })).toBe(false);
    expect(shouldStumble({ ...base, horizontalSpeed: 6, propMass: 900, rng: () => 0 })).toBe(false);
  });
  it('pouso forte derruba', () => {
    expect(hardLanding(-14, 12.5)).toBe(true);
    expect(hardLanding(-6, 12.5)).toBe(false);
  });
  it('câmera recua até a parede', () => {
    expect(cameraDistance(6, null)).toBe(6);
    expect(cameraDistance(6, 3)).toBeCloseTo(2.75);
    expect(cameraDistance(6, 0.2)).toBe(0.6);
  });
});
