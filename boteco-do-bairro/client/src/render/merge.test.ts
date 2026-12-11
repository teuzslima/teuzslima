import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { mesclarEstaticos } from './merge';

const malhas = (o: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  o.traverse((x) => (x as THREE.Mesh).isMesh && out.push(x as THREE.Mesh));
  return out;
};

describe('mesclarEstaticos', () => {
  it('junta caixas de cores diferentes num único material com cor por vértice', () => {
    const g = new THREE.Group();
    for (const [i, c] of ['#ff0000', '#00ff00', '#0000ff'].entries()) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }));
      m.position.x = i * 2;
      g.add(m);
    }
    mesclarEstaticos(g);
    const r = malhas(g);
    expect(r).toHaveLength(1);
    expect((r[0].material as THREE.MeshStandardMaterial).vertexColors).toBe(true);
    r[0].geometry.computeBoundingBox();
    expect(r[0].geometry.boundingBox!.max.x).toBeCloseTo(4.5);
  });

  it('preserva malhas com nome, emissivas e InstancedMesh', () => {
    const g = new THREE.Group();
    const tela = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial());
    tela.name = 'tela';
    const brilho = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ emissive: '#ffffff' }));
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 3);
    g.add(tela, brilho, inst, new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
    mesclarEstaticos(g);
    expect(g.getObjectByName('tela')).toBe(tela);
    expect(g.children).toContain(inst);
    expect(malhas(g).length).toBe(4); // tela + instanciada + emissiva + 1 lisa
  });

  it('não entra em subárvores marcadas para pular (visuais trocáveis por .glb)', () => {
    const g = new THREE.Group();
    const trocavel = new THREE.Group();
    trocavel.name = 'cone';
    trocavel.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
    g.add(trocavel);
    mesclarEstaticos(g, (o) => o.name === 'cone');
    expect(trocavel.children).toHaveLength(1);
  });

  it('mistura geometria indexada e não indexada sem quebrar', () => {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(), mat), new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), mat));
    mesclarEstaticos(g);
    expect(malhas(g)).toHaveLength(1);
  });
});
