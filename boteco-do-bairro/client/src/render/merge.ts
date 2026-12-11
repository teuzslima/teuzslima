import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const ATRIBUTOS = ['position', 'normal', 'uv', 'color'];

/** Materiais "lisos" (sem textura, opacos, sem brilho próprio) viram um material com cor por vértice. */
const lisos = new Map<string, THREE.MeshStandardMaterial>();
function chaveLisa(m: THREE.Material): string | null {
  const s = m as THREE.MeshStandardMaterial;
  if (!s.isMeshStandardMaterial || s.map || s.transparent || s.vertexColors || s.side !== THREE.FrontSide) return null;
  if (s.emissive.getHex() !== 0 && s.emissiveIntensity > 0) return null;
  return `liso|${s.roughness.toFixed(2)}|${s.metalness.toFixed(2)}`;
}
function materialLiso(chave: string, base: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  let m = lisos.get(chave);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: base.roughness, metalness: base.metalness });
    lisos.set(chave, m);
  }
  return m;
}

/**
 * Junta as malhas estáticas de uma árvore em uma malha por material (e por "projeta sombra").
 * Reduz centenas de draw calls para algumas dezenas. Não mexe em:
 * malhas com nome (ex.: 'tela', 'brasa'), InstancedMesh, malhas multimaterial,
 * e subárvores para as quais `pular` retorna true (ex.: visuais que serão trocados por .glb).
 */
export function mesclarEstaticos(raiz: THREE.Object3D, pular: (o: THREE.Object3D) => boolean = () => false): void {
  raiz.updateMatrixWorld(true);
  const inv = raiz.matrixWorld.clone().invert();
  const grupos = new Map<string, { mat: THREE.Material; sombra: boolean; recebe: boolean; geos: THREE.BufferGeometry[] }>();
  const remover: THREE.Mesh[] = [];
  const m4 = new THREE.Matrix4();

  const visitar = (o: THREE.Object3D) => {
    if (o !== raiz && pular(o)) return;
    const m = o as THREE.Mesh;
    if (m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh && !(m as THREE.SkinnedMesh).isSkinnedMesh && !Array.isArray(m.material) && !m.name) {
      const original = m.material as THREE.Material;
      const lisa = chaveLisa(original);
      const mat = lisa ? materialLiso(lisa, original as THREE.MeshStandardMaterial) : original;
      const chave = `${lisa ?? original.uuid}|${m.castShadow}|${m.receiveShadow}`;
      let g = grupos.get(chave);
      if (!g) grupos.set(chave, (g = { mat, sombra: m.castShadow, recebe: m.receiveShadow, geos: [] }));
      const geo = m.geometry.clone();
      for (const nome of Object.keys(geo.attributes)) if (!ATRIBUTOS.includes(nome) || nome === 'color') geo.deleteAttribute(nome);
      if (lisa) {
        const c = (original as THREE.MeshStandardMaterial).color;
        const n = geo.getAttribute('position').count;
        const cores = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) cores.set([c.r, c.g, c.b], i * 3);
        geo.setAttribute('color', new THREE.BufferAttribute(cores, 3));
      }
      geo.morphAttributes = {};
      geo.clearGroups();
      geo.applyMatrix4(m4.multiplyMatrices(inv, m.matrixWorld));
      g.geos.push(geo);
      remover.push(m);
    }
    for (const c of [...o.children]) visitar(c);
  };
  visitar(raiz);

  for (const m of remover) m.removeFromParent();
  for (const g of grupos.values()) {
    if (g.geos.length === 0) continue;
    const algumSemIndice = g.geos.some((x) => !x.index);
    const geos = algumSemIndice ? g.geos.map((x) => (x.index ? x.toNonIndexed() : x)) : g.geos;
    // todos precisam ter os mesmos atributos
    const comuns = ATRIBUTOS.filter((a) => geos.every((x) => x.getAttribute(a)));
    for (const x of geos) for (const nome of Object.keys(x.attributes)) if (!comuns.includes(nome)) x.deleteAttribute(nome);
    const unida = mergeGeometries(geos, false);
    if (!unida) {
      console.warn('[merge] falhou para', g.mat.name || g.mat.type);
      continue;
    }
    const malha = new THREE.Mesh(unida, g.mat);
    malha.castShadow = g.sombra;
    malha.receiveShadow = g.recebe;
    raiz.add(malha);
  }
}
