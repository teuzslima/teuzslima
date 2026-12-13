import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/** Vinheta + granulado leve, aplicados depois do bloom. Também a visão de bêbado, a ressaca e o apagão. */
const VinhetaGrao = {
  uniforms: {
    tDiffuse: { value: null },
    uTempo: { value: 0 },
    uVinheta: { value: 0.32 },
    uGrao: { value: 0.035 },
    uBebado: { value: 0 },
    uRessaca: { value: 0 },
    uEscuro: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTempo, uVinheta, uGrao, uBebado, uRessaca, uEscuro;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 uv = vUv;
      // bêbado: a tela ondula devagar e a imagem dobra (visão dupla que vai e volta)
      float b = uBebado;
      uv += vec2(sin(uv.y * 6.0 + uTempo * 1.3), cos(uv.x * 5.0 + uTempo * 1.1)) * 0.006 * b;
      vec4 c = texture2D(tDiffuse, uv);
      if (b > 0.01) {
        vec2 off = vec2(sin(uTempo * 0.9), cos(uTempo * 0.7)) * 0.018 * b;
        vec4 c2 = texture2D(tDiffuse, uv + off);
        vec4 c3 = texture2D(tDiffuse, uv - off * 0.5);
        c = mix(c, (c + c2 + c3) / 3.0, 0.4 + 0.4 * b);
      }
      // ressaca: luz incomoda (estoura um pouco e lava as cores)
      c.rgb = mix(c.rgb, vec3(dot(c.rgb, vec3(0.333))) * 1.25 + 0.05, uRessaca * 0.35);
      vec2 d = vUv - 0.5;
      float vin = uVinheta + 0.35 * b + 0.9 * uEscuro;
      float v = smoothstep(0.85, 0.2, length(d) * (1.0 + vin));
      c.rgb *= mix(1.0 - min(vin, 1.0), 1.0, v);
      c.rgb *= 1.0 - uEscuro;
      c.rgb += (hash(vUv * 1000.0 + uTempo) - 0.5) * uGrao;
      gl_FragColor = c;
    }
  `,
};

export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private vinheta: ShaderPass;
  private bloom: UnrealBloomPass;
  /** Resolução adaptativa: cai quando o quadro passa de ~22 ms e volta quando sobra folga. */
  private ratio: number;
  private maxRatio: number;
  private somaMs = 0;
  private quadros = 0;

  constructor(container: HTMLElement) {
    // o composer desenha num alvo próprio: MSAA no canvas só gastaria memória e banda
    this.gl = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.maxRatio = Math.min(window.devicePixelRatio, 1.25);
    this.ratio = this.maxRatio;
    this.gl.setPixelRatio(this.ratio);
    this.gl.setSize(window.innerWidth, window.innerHeight);
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.05;
    container.appendChild(this.gl.domElement);

    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 400);

    this.composer = new EffectComposer(this.gl);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    const res = new THREE.Vector2(window.innerWidth / 2, window.innerHeight / 2);
    this.bloom = new UnrealBloomPass(res, 0.55, 0.6, 0.82);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.vinheta = new ShaderPass(VinhetaGrao);
    this.composer.addPass(this.vinheta);

    window.addEventListener('resize', () => this.resize());
  }

  get canvas(): HTMLCanvasElement {
    return this.gl.domElement;
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.gl.setSize(w, h);
    this.composer.setPixelRatio(this.ratio);
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w / 2, h / 2);
  }

  /** Efeitos de embriaguez na tela (0..1 cada). `escuro` = apagando/apagado. */
  efeitos(bebado: number, ressaca: number, escuro: number): void {
    const u = this.vinheta.uniforms;
    u.uBebado.value = bebado;
    u.uRessaca.value = ressaca;
    u.uEscuro.value = escuro;
  }

  /** Mede o tempo de quadro e ajusta a resolução interna (sem trocar shaders). */
  private adaptar(dt: number): void {
    if (dt <= 0 || dt > 0.5) return;
    this.somaMs += dt * 1000;
    this.quadros++;
    if (this.somaMs < 2000) return;
    const media = this.somaMs / this.quadros;
    this.somaMs = 0;
    this.quadros = 0;
    let novo = this.ratio;
    if (media > 22 && this.ratio > 0.6) novo = Math.max(0.6, this.ratio - 0.15);
    else if (media < 13 && this.ratio < this.maxRatio) novo = Math.min(this.maxRatio, this.ratio + 0.15);
    if (novo === this.ratio) return;
    this.ratio = novo;
    this.gl.setPixelRatio(novo);
    this.resize();
  }

  render(tempo: number, dt = 0): void {
    this.adaptar(dt);
    this.vinheta.uniforms.uTempo.value = tempo % 100;
    this.composer.render();
  }
}
