import * as THREE from 'three';
import { chanceTosse, duracao, FATOR_CORRIDA_FUMANDO, novaBolsa, pegarParaFumar, type Bolsa, type Fumando } from '@boteco/shared';
import type { Character } from '../entities/Character';
import type { Fumaca } from '../render/Fumaca';
import { tocar } from '../audio/Sfx';
import type { AssetRegistry } from '../assets/AssetRegistry';

const T_ACENDER = 1.1;
const T_TRAGO = 1.6;

/** Cigarro na mão do boneco: acender, tragar, baforar, tossir e apagar. */
export class Fumante {
  readonly bolsa: Bolsa = novaBolsa();
  /** Acendeu (tirou um da bolsa): o Game avisa o servidor. */
  aoAcender: () => void = () => {};
  fumo: Fumando | null = null;
  private acendT = -1;
  private tragoT = -1;
  private proxTrago = 0;
  private tosseT = 0;
  private fiapoT = 0;
  private soltou = false;

  private mao = new THREE.Group();
  private papel: THREE.Mesh;
  private filtro: THREE.Mesh;
  private ponta: THREE.Mesh;
  private chama: THREE.Mesh;
  private matPonta = new THREE.MeshStandardMaterial({ color: '#ff5a1f', emissive: '#ff3a00', emissiveIntensity: 1.2 });
  private _v = new THREE.Vector3();
  private _v2 = new THREE.Vector3();

  constructor(
    private char: Character,
    private fumaca: Fumaca,
    private avisar: (msg: string) => void,
    assets?: AssetRegistry,
  ) {
    // Cigarro preso na mão direita, apontando para a frente do boneco (+Z local)
    this.mao.scale.setScalar(2.1); // proporção de brinquedo: cigarro legível na mão chibi
    char.suporteCigarro.add(this.mao);
    const geo = new THREE.CylinderGeometry(0.0095, 0.0095, 1, 10);
    geo.rotateX(Math.PI / 2);
    geo.translate(0, 0, 0.5);
    this.filtro = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#d9a35b', roughness: 0.8 }));
    this.papel = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.9 }));
    this.ponta = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 10, 8), this.matPonta);
    this.chama = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.045, 8), new THREE.MeshBasicMaterial({ color: '#ffd166', toneMapped: false }));
    this.chama.rotation.x = Math.PI / 2;
    this.mao.add(this.filtro, this.papel, this.ponta, this.chama);
    // Se houver modelo .glb do cigarro, ele substitui papel/filtro (a ponta acesa continua procedural)
    if (assets?.tem('cigarro')) {
      const v = assets.visual('cigarro', () => new THREE.Group());
      this.mao.add(v);
      this.papel.visible = this.filtro.visible = false;
    }
    this.mao.visible = false;
  }

  get ativo(): boolean {
    return this.fumo !== null || this.acendT >= 0;
  }

  /** Tecla C: acende (se não estiver fumando) ou joga fora. */
  alternar(): void {
    if (this.ativo) {
      this.apagar('Jogou fora. Bituca no lixo, hein?');
      return;
    }
    const pego = pegarParaFumar(this.bolsa);
    if (!pego) {
      this.avisar(this.bolsa.isqueiro ? 'Acabou o cigarro. Enrole um (R) ou compre no mercadinho.' : 'Cadê o isqueiro?');
      return;
    }
    this.fumo = { tipo: pego.tipo, qualidade: pego.qualidade, restante: 1 };
    this.aoAcender();
    this.acendT = 0;
    this.mao.visible = true;
    this.montarVisual();
  }

  private montarVisual(): void {
    if (!this.fumo) return;
    const enrolado = this.fumo.tipo === 'enrolado';
    this.filtro.visible = !enrolado && this.papel.visible !== false;
    (this.papel.material as THREE.MeshStandardMaterial).color.set(enrolado ? '#e8dfc8' : '#f4f1ea');
    this.papel.scale.set(enrolado ? 1.35 : 1, enrolado ? 1.35 : 1, 1);
    // enrolado torto fica entortado mesmo
    this.mao.rotation.set(0, this.fumo.qualidade === 'torto' ? 0.35 : 0, this.fumo.qualidade === 'torto' ? 0.25 : 0);
  }

  apagar(msg?: string): void {
    this.fumo = null;
    this.acendT = -1;
    this.tragoT = -1;
    this.mao.visible = false;
    if (msg) this.avisar(msg);
  }

  /** 0..1, quanto a mão está na boca (para a pose). */
  get fumar(): number {
    if (this.acendT >= 0) return THREE.MathUtils.smoothstep(this.acendT, 0, 0.3) * (1 - THREE.MathUtils.smoothstep(this.acendT, T_ACENDER - 0.3, T_ACENDER));
    if (this.tragoT >= 0) return THREE.MathUtils.smoothstep(this.tragoT, 0, 0.4) * (1 - THREE.MathUtils.smoothstep(this.tragoT, 1.0, 1.4));
    return 0;
  }

  get tosse(): number {
    return Math.min(1, this.tosseT);
  }

  get fatorCorrida(): number {
    return this.ativo ? FATOR_CORRIDA_FUMANDO : 1;
  }

  update(dt: number, caido: boolean): void {
    this.tosseT = Math.max(0, this.tosseT - dt);
    if (!this.fumo) return;
    const f = this.fumo;

    // Acendendo
    if (this.acendT >= 0) {
      const antes = this.acendT;
      this.acendT += dt;
      if (antes < 0.35 && this.acendT >= 0.35) tocar('isqueiro', 0.7);
      this.chama.visible = this.acendT > 0.35 && this.acendT < 0.85;
      if (this.acendT >= T_ACENDER) {
        this.acendT = -1;
        this.chama.visible = false;
        this.proxTrago = 1.2;
      }
    } else {
      this.chama.visible = false;
    }

    // Queima sozinho
    const dur = duracao(f.tipo, f.qualidade);
    f.restante -= dt / dur;

    // Tragadas
    if (this.acendT < 0) {
      if (this.tragoT < 0) {
        this.proxTrago -= dt;
        if (this.proxTrago <= 0 && !caido) {
          this.tragoT = 0;
          this.soltou = false;
        }
      } else {
        const antes = this.tragoT;
        this.tragoT += dt;
        if (antes < 0.45 && this.tragoT >= 0.45) tocar('tragada', 0.5);
        if (this.tragoT > 0.4 && this.tragoT < 1.0) f.restante -= dt * 0.04;
        if (!this.soltou && this.tragoT >= 1.45) {
          this.soltou = true;
          tocar('baforada', 0.45);
          this.baforada(8, 0.9);
          if (Math.random() < chanceTosse(f.tipo, f.qualidade)) {
            this.tosseT = 1.3;
            tocar('tosse', 0.8);
            this.baforada(5, 1.6);
          }
        }
        if (this.tragoT >= T_TRAGO + 0.2) {
          this.tragoT = -1;
          this.proxTrago = 4 + Math.random() * 3;
        }
      }
    }

    // Visual: tamanho que sobra e brasa
    const comp = 0.065 * Math.max(0, f.restante) + 0.006;
    const filtro = f.tipo === 'cigarro' ? 0.025 : 0;
    this.filtro.scale.z = filtro;
    this.papel.position.z = filtro;
    this.papel.scale.z = comp;
    this.ponta.position.z = filtro + comp;
    this.chama.position.z = filtro + comp + 0.02;
    const puxando = this.tragoT > 0.4 && this.tragoT < 1.0;
    this.matPonta.emissiveIntensity = THREE.MathUtils.lerp(this.matPonta.emissiveIntensity, puxando ? 5 : 1.2 + Math.sin(performance.now() / 180) * 0.2, 1 - Math.exp(-dt * 8));

    // Fiapo de fumaça saindo da ponta
    this.fiapoT -= dt;
    if (this.fiapoT <= 0 && this.acendT < 0) {
      this.fiapoT = 0.16;
      this.ponta.getWorldPosition(this._v);
      this.fumaca.emitir(this._v, this._v2.set((Math.random() - 0.5) * 0.05, 0.25, (Math.random() - 0.5) * 0.05), { vida: 2.2, tam0: 0.03, tam1: 0.28, op: 0.35 });
    }

    if (f.restante <= 0) this.apagar('Acabou. Só sobrou a bituca.');
  }

  /** Solta fumaça pela boca, para a frente. */
  private baforada(n: number, forca: number): void {
    const cab = this.char.partes.cabeca;
    cab.updateWorldMatrix(true, false);
    const boca = cab.localToWorld(this._v.set(0, -0.1, 0.36));
    const frente = this._v2.set(0, 0, 1).transformDirection(this.char.grupo.matrixWorld);
    for (let i = 0; i < n; i++) {
      const vel = frente.clone().multiplyScalar(forca * (0.6 + Math.random() * 0.6)).add(new THREE.Vector3((Math.random() - 0.5) * 0.3, Math.random() * 0.2, (Math.random() - 0.5) * 0.3));
      this.fumaca.emitir(boca, vel, { vida: 1.8 + Math.random(), tam0: 0.08, tam1: 0.7, op: 0.5 });
    }
  }
}
