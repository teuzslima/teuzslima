import * as THREE from 'three';

/**
 * Céu de começo de noite: horizonte laranja/rosado, zênite roxo-azulado, estrelas e lua.
 * Também cria as luzes globais (lua com sombra e luz ambiente).
 */
export class Sky {
  readonly lua: THREE.DirectionalLight;
  private alvoSombra = new THREE.Object3D();
  private grupo = new THREE.Group();

  constructor(scene: THREE.Scene) {
    scene.background = new THREE.Color('#1d1438');
    scene.fog = new THREE.Fog('#2a1d4a', 35, 125);

    const domo = new THREE.Mesh(
      new THREE.SphereGeometry(300, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          cTopo: { value: new THREE.Color('#120c2e') },
          cMeio: { value: new THREE.Color('#3b2463') },
          cHorizonte: { value: new THREE.Color('#ff8a5c') },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 cTopo, cMeio, cHorizonte;
          varying vec3 vDir;
          void main() {
            float h = vDir.y;
            vec3 c = mix(cHorizonte, cMeio, smoothstep(-0.02, 0.18, h));
            c = mix(c, cTopo, smoothstep(0.18, 0.7, h));
            gl_FragColor = vec4(c, 1.0);
          }
        `,
      }),
    );
    domo.renderOrder = -10;
    this.grupo.add(domo);

    // Estrelas
    const n = 600;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2;
      const y = 0.15 + Math.random() * 0.85;
      const r = Math.sqrt(1 - y * y);
      pos.set([Math.cos(th) * r * 280, y * 280, Math.sin(th) * r * 280], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.grupo.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#fff6e0', size: 1.4, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 })));

    // Lua
    const lua = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.MeshBasicMaterial({ color: '#fff3d6', fog: false, toneMapped: false }));
    lua.position.set(-120, 140, -200);
    lua.lookAt(0, 0, 0);
    this.grupo.add(lua);
    scene.add(this.grupo);

    // Luzes globais
    scene.add(new THREE.HemisphereLight('#6b5aa8', '#3a2a22', 0.9));
    scene.add(new THREE.AmbientLight('#4a3d70', 0.35));
    this.lua = new THREE.DirectionalLight('#a9b8ff', 0.75);
    this.lua.position.set(-30, 50, -40);
    this.lua.castShadow = true;
    this.lua.shadow.mapSize.set(2048, 2048);
    const cam = this.lua.shadow.camera;
    cam.left = cam.bottom = -28;
    cam.right = cam.top = 28;
    cam.near = 1;
    cam.far = 140;
    this.lua.shadow.bias = -0.0005;
    this.lua.shadow.normalBias = 0.03;
    this.lua.target = this.alvoSombra;
    scene.add(this.lua, this.alvoSombra);
  }

  /** Céu e sombra acompanham o jogador. */
  seguir(p: THREE.Vector3): void {
    this.grupo.position.set(p.x, 0, p.z);
    this.alvoSombra.position.set(Math.round(p.x), 0, Math.round(p.z));
    this.lua.position.set(this.alvoSombra.position.x - 30, 50, this.alvoSombra.position.z - 40);
  }
}
