import * as THREE from 'three';
import { aparenciaAleatoria, alturaChao, mulberry32 } from '@boteco/shared';
import { Character } from '../entities/Character';
import { novaPose, poseAnimada, type ParamsPose } from '../entities/pose';
import { ALTURA_SENTADO } from './MesasJogo3D';

/** O que o desenho precisa de um NPC (vem do Expediente local ou do estado da sala). */
export interface NpcDesenho {
  id: string;
  nome: string;
  seed: number;
  tipo: string;
  x: number;
  z: number;
  yaw: number;
  estado: string;
  fala: string;
}

interface Boneco {
  char: Character;
  nome: string;
  pos: THREE.Vector3;
  yaw: number;
  alvo: { x: number; z: number; yaw: number };
  estado: string;
  fala: string;
  pr: ParamsPose;
  pose: ReturnType<typeof novaPose>;
  vel: number;
}

const lerpAng = (a: number, b: number, k: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
};

/**
 * Os moradores (NPCs) desenhados: bonecos do mesmo estilo dos jogadores, sem física (atravessáveis),
 * andando suavizados entre as fotos que chegam (4 por segundo).
 */
/** Distância (m) a partir da qual o NPC some. */
const LONGE = 45;

export class Npcs3D {
  private bonecos = new Map<string, Boneco>();
  /** Quem acabou de falar algo novo (o Game põe no balão). */
  falas: { id: string; texto: string }[] = [];

  constructor(private scene: THREE.Scene) {}

  sincronizar(lista: NpcDesenho[]): void {
    const vistos = new Set<string>();
    for (const n of lista) {
      vistos.add(n.id);
      let b = this.bonecos.get(n.id);
      if (!b) {
        const char = new Character(aparenciaAleatoria(mulberry32(n.seed)));
        this.scene.add(char.grupo);
        b = {
          char,
          nome: n.nome,
          pos: new THREE.Vector3(n.x, alturaChao(n.x, n.z), n.z),
          yaw: n.yaw,
          alvo: { x: n.x, z: n.z, yaw: n.yaw },
          estado: n.estado,
          fala: '',
          pr: { fase: Math.random() * 6, andar: 0, correr: 0, noAr: false, emote: 'nenhum', t: Math.random() * 10, empurrao: 0, balanco: 0 },
          pose: novaPose(),
          vel: 0,
        };
        this.bonecos.set(n.id, b);
      }
      b.alvo = { x: n.x, z: n.z, yaw: n.yaw };
      b.estado = n.estado;
      if (n.fala && n.fala !== b.fala) this.falas.push({ id: n.id, texto: n.fala });
      b.fala = n.fala;
    }
    for (const [id, b] of this.bonecos)
      if (!vistos.has(id)) {
        this.scene.remove(b.char.grupo);
        this.bonecos.delete(id);
      }
  }

  update(dt: number, olho?: THREE.Vector3): void {
    for (const b of this.bonecos.values()) {
      const dx = b.alvo.x - b.pos.x;
      const dz = b.alvo.z - b.pos.z;
      const d = Math.hypot(dx, dz);
      // longe demais (nasceu agora, teleporte): pula direto
      if (d > 4) b.pos.set(b.alvo.x, b.pos.y, b.alvo.z);
      else {
        const passo = Math.min(d, Math.max(1.4, d * 4) * dt);
        if (d > 1e-4) b.pos.add(new THREE.Vector3((dx / d) * passo, 0, (dz / d) * passo));
      }
      const v = d > 0.03 ? Math.min(2, d * 4) : 0;
      b.vel = THREE.MathUtils.lerp(b.vel, v, Math.min(1, dt * 6));
      const sentado = b.estado === 'sentado' || b.estado === 'dormindo';
      const chao = alturaChao(b.pos.x, b.pos.z);
      b.pos.y = sentado ? chao + (b.estado === 'dormindo' ? 0.5 : ALTURA_SENTADO) : chao;
      b.yaw = lerpAng(b.yaw, d > 0.05 && !sentado ? Math.atan2(dx, dz) : b.alvo.yaw, Math.min(1, dt * 8));
      // longe da câmera: nem desenha nem anima (cada boneco são dezenas de draw calls)
      const longe = !!olho && b.pos.distanceToSquared(olho) > LONGE * LONGE;
      b.char.grupo.visible = !longe;
      if (longe) continue;
      const pr = b.pr;
      pr.t += dt;
      pr.andar = sentado ? 0 : Math.min(1, b.vel / 1.25);
      pr.correr = sentado ? 0 : Math.max(0, (b.vel - 1.4) / 1.5);
      pr.fase += dt * (5 + b.vel * 4) * (pr.andar > 0.05 ? 1 : 0);
      pr.emote = sentado ? 'sentar' : b.estado === 'comprando' && Math.sin(pr.t * 0.7) > 0.6 ? 'acenar' : 'nenhum';
      pr.enrolar = 0;
      // discutindo: braços para frente e balanço de quem está bravo
      const bravo = b.estado === 'discutindo';
      pr.empurrao = bravo ? Math.max(0, Math.sin(pr.t * 3.1)) * 0.55 : 0;
      pr.balanco = bravo ? Math.sin(pr.t * 5) * 0.08 : 0;
      b.char.grupo.position.copy(b.pos);
      b.char.grupo.rotation.set(0, b.yaw, 0);
      b.char.aplicarPose(poseAnimada(pr, b.pose), dt);
      // cochilando: cabeça caída de lado
      if (b.estado === 'dormindo') {
        b.char.partes.cabeca.rotation.x += 0.45;
        b.char.partes.cabeca.rotation.z += 0.25 + Math.sin(pr.t * 0.8) * 0.05;
      }
    }
  }

  /** Para as etiquetas de nome. */
  cada(cb: (id: string, nome: string, topo: THREE.Vector3, estado: string) => void): void {
    const v = new THREE.Vector3();
    for (const [id, b] of this.bonecos) cb(id, b.nome, v.copy(b.pos).add(new THREE.Vector3(0, b.estado === 'sentado' || b.estado === 'dormindo' ? 1.55 : 1.95, 0)), b.estado);
  }

  posicao(id: string): THREE.Vector3 | null {
    return this.bonecos.get(id)?.pos ?? null;
  }

  destruir(): void {
    for (const b of this.bonecos.values()) this.scene.remove(b.char.grupo);
    this.bonecos.clear();
  }
}

