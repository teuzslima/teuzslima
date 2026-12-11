import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Fábrica de visuais trocáveis.
 * Cada objeto do jogo nasce com um placeholder procedural. Se o id estiver listado em
 * `assets/models/manifest.json`, o .glb correspondente é carregado e substitui o placeholder.
 * Colisores NUNCA vêm do .glb: trocar o modelo não altera a física.
 */
export class AssetRegistry {
  private disponiveis = new Set<string>();
  private cache = new Map<string, Promise<THREE.Group>>();
  private loader = new GLTFLoader();
  private base = `${import.meta.env.BASE_URL}assets/models/`;

  async carregarManifesto(): Promise<void> {
    try {
      const r = await fetch(`${this.base}manifest.json`);
      if (!r.ok) return;
      const lista: string[] = await r.json();
      lista.forEach((id) => this.disponiveis.add(id));
    } catch {
      /* sem manifesto: tudo placeholder */
    }
  }

  tem(id: string): boolean {
    return this.disponiveis.has(id);
  }

  /** Cria o visual: devolve um grupo com o placeholder e troca pelo .glb quando ele carregar. */
  visual(id: string, placeholder: () => THREE.Object3D): THREE.Group {
    const g = new THREE.Group();
    g.name = id;
    g.add(placeholder());
    if (this.disponiveis.has(id)) {
      this.modelo(id)
        .then((m) => {
          g.clear();
          g.add(m.clone(true));
        })
        .catch((e) => console.warn(`[assets] falhou ${id}.glb, mantendo placeholder`, e));
    }
    return g;
  }

  private modelo(id: string): Promise<THREE.Group> {
    let p = this.cache.get(id);
    if (!p) {
      p = this.loader.loadAsync(`${this.base}${id}.glb`).then((gltf) => {
        gltf.scene.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
        });
        return gltf.scene;
      });
      this.cache.set(id, p);
    }
    return p;
  }
}

/** Materiais compartilhados por cor (evita centenas de materiais iguais). */
const mats = new Map<string, THREE.MeshStandardMaterial>();
export function mat(cor: string, opts: { rough?: number; metal?: number; emissive?: string; emissiveIntensity?: number } = {}): THREE.MeshStandardMaterial {
  const k = `${cor}|${opts.rough ?? 0.65}|${opts.metal ?? 0}|${opts.emissive ?? ''}|${opts.emissiveIntensity ?? 1}`;
  let m = mats.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: cor, roughness: opts.rough ?? 0.65, metalness: opts.metal ?? 0 });
    if (opts.emissive) {
      m.emissive.set(opts.emissive);
      m.emissiveIntensity = opts.emissiveIntensity ?? 1;
    }
    mats.set(k, m);
  }
  return m;
}

/** Atalho: malha de caixa com sombra. */
export function caixa(w: number, h: number, d: number, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
