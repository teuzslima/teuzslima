import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PARTES, PARTES_LISTA, ancoras, poseAnimada, poseParado, type Parte } from './pose';

function extremos(parte: Parte, pos: THREE.Vector3, quat: THREE.Quaternion) {
  const d = PARTES[parte];
  const meio = d.meiaAltura + d.raio;
  const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
  return { topo: pos.clone().addScaledVector(dir, meio), base: pos.clone().addScaledVector(dir, -meio) };
}

describe('esqueleto chibi', () => {
  it('em pé, os pés tocam o chão (y≈0)', () => {
    const p = poseParado();
    for (const perna of ['pernaE', 'pernaD'] as const) {
      const { base } = extremos(perna, p[perna].pos, p[perna].quat);
      expect(base.y).toBeCloseTo(0, 2);
    }
  });

  it('cabeça é a parte mais alta e o boneco tem ~1,7 m', () => {
    const p = poseParado();
    const topo = p.cabeca.pos.y + PARTES.cabeca.raio;
    expect(topo).toBeGreaterThan(1.6);
    expect(topo).toBeLessThan(1.85);
    for (const k of PARTES_LISTA) if (k !== 'cabeca') expect(p[k].pos.y).toBeLessThan(p.cabeca.pos.y);
  });

  it('as âncoras das juntas coincidem no mundo para qualquer pose animada', () => {
    const p = poseAnimada({ fase: 1.1, andar: 1, correr: 1, noAr: false, emote: 'nenhum', t: 3, empurrao: 0.4, balanco: 0.1 });
    for (const parte of ['cabeca', 'bracoE', 'bracoD'] as const) {
      const a = ancoras(parte);
      const noTronco = a.noTronco.clone().applyQuaternion(p.tronco.quat).add(p.tronco.pos);
      const naParte = a.naParte.clone().applyQuaternion(p[parte].quat).add(p[parte].pos);
      expect(noTronco.distanceTo(naParte)).toBeLessThan(1e-5);
    }
  });

  it('andar mexe as pernas em fases opostas', () => {
    const p = poseAnimada({ fase: Math.PI / 2, andar: 1, correr: 0, noAr: false, emote: 'nenhum', t: 0, empurrao: 0, balanco: 0 });
    expect(Math.sign(p.pernaE.pos.z)).toBe(-Math.sign(p.pernaD.pos.z));
  });

  it('fumar leva a mão direita perto da boca', () => {
    const p = poseAnimada({ fase: 0, andar: 0, correr: 0, noAr: false, emote: 'nenhum', t: 0, empurrao: 0, balanco: 0, fumar: 1 });
    const d = PARTES.bracoD;
    const mao = new THREE.Vector3(0, -(d.meiaAltura + d.raio), 0).applyQuaternion(p.bracoD.quat).add(p.bracoD.pos);
    const boca = new THREE.Vector3(0, -0.1, PARTES.cabeca.raio).applyQuaternion(p.cabeca.quat).add(p.cabeca.pos);
    expect(mao.distanceTo(boca)).toBeLessThan(0.3);
  });

  it('acenar levanta a mão direita acima da cabeça', () => {
    const p = poseAnimada({ fase: 0, andar: 0, correr: 0, noAr: false, emote: 'acenar', t: 0, empurrao: 0, balanco: 0 });
    expect(p.bracoD.pos.y).toBeGreaterThan(PARTES.bracoD.pivo.y);
  });

  const base = { fase: 0, andar: 0, correr: 0, noAr: false, t: 1, empurrao: 0, balanco: 0 };
  const menorY = (p: ReturnType<typeof poseParado>) =>
    Math.min(
      ...PARTES_LISTA.map((k) => {
        const d = PARTES[k];
        const eixo = new THREE.Vector3(0, d.meiaAltura, 0).applyQuaternion(p[k].quat);
        return p[k].pos.y - Math.abs(eixo.y) - d.raio;
      }),
    );

  it('sentado: pernas para a frente, perto do chão e sem atravessar', () => {
    const p = poseAnimada({ ...base, emote: 'sentar' });
    expect(p.pernaE.pos.z).toBeGreaterThan(0.15);
    expect(p.tronco.pos.y).toBeLessThan(0.5);
    expect(menorY(p)).toBeGreaterThan(-0.12);
  });

  it('deitado: corpo na horizontal, olhando para cima e acima do chão', () => {
    const p = poseAnimada({ ...base, emote: 'deitar' });
    expect(Math.abs(p.cabeca.pos.y - p.pernaE.pos.y)).toBeLessThan(0.35);
    const frente = new THREE.Vector3(0, 0, 1).applyQuaternion(p.cabeca.quat);
    expect(frente.y).toBeGreaterThan(0.8);
    expect(menorY(p)).toBeGreaterThan(-0.12);
  });

  it('brindar ergue a mão direita na frente do peito', () => {
    const p = poseAnimada({ ...base, emote: 'brindar' });
    expect(p.bracoD.pos.z).toBeGreaterThan(0.1);
    expect(p.bracoD.pos.y).toBeGreaterThan(0.9);
  });
});
