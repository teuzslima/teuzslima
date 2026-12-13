/** Ações discretas (consumidas uma vez). */
export type Acao = 'pular' | 'cair' | 'empurrar' | 'acenar' | 'dancar' | 'brindar' | 'sentar' | 'deitar' | 'ajuda' | 'fps' | 'fumar' | 'enrolar' | 'comprar' | 'item' | 'usar' | 'trabalhar';

const TECLAS: Record<string, Acao> = {
  Space: 'pular',
  KeyF: 'cair',
  KeyE: 'empurrar',
  Digit1: 'acenar',
  Digit2: 'dancar',
  Digit3: 'brindar',
  Digit4: 'sentar',
  Digit5: 'deitar',
  KeyH: 'ajuda',
  KeyC: 'fumar',
  KeyR: 'enrolar',
  KeyG: 'comprar',
  KeyQ: 'item',
  KeyV: 'usar',
  KeyT: 'trabalhar',
  F3: 'fps',
};

// Mapeamento padrão (Xbox/PlayStation): A=0, B=1, X=2, Y=3, LB=4, RB=5, LT=6, RT=7
const BOTOES: Record<number, Acao> = { 0: 'pular', 1: 'cair', 2: 'empurrar', 3: 'dancar', 4: 'acenar', 5: 'brindar', 8: 'comprar', 9: 'item', 11: 'usar', 12: 'fumar', 10: 'trabalhar', 13: 'enrolar', 14: 'sentar', 15: 'deitar' };

export class Input {
  /** Sentado numa mesa de jogo: o clique é para a interface, não trava o mouse. */
  semTrava = false;
  private teclas = new Set<string>();
  private pendentes = new Set<Acao>();
  private botoesAntes: boolean[] = [];
  /** Delta do mouse acumulado desde a última leitura. */
  private mouseDX = 0;
  private mouseDY = 0;
  private roda = 0;
  /** Eixos de movimento (-1..1). */
  frente = 0;
  lado = 0;
  correndo = false;
  /** Câmera pelo analógico direito (rad/s). */
  camX = 0;
  camY = 0;
  usandoGamepad = false;
  /** Neste quadro apertou esquerda/direita (minijogo de enrolar). */
  apertouEsq = false;
  apertouDir = false;
  /** Botão principal (Espaço / A) seguro agora. */
  segurandoPrincipal = false;
  private pendEsq = false;
  private pendDir = false;

  constructor(private alvo: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      this.teclas.add(e.code);
      const a = TECLAS[e.code];
      if (a && !e.repeat) this.pendentes.add(a);
      if (!e.repeat && (e.code === 'KeyA' || e.code === 'ArrowLeft')) this.pendEsq = true;
      if (!e.repeat && (e.code === 'KeyD' || e.code === 'ArrowRight')) this.pendDir = true;
      if (e.code === 'Space' || e.code === 'F3') e.preventDefault();
      this.usandoGamepad = false;
    });
    window.addEventListener('keyup', (e) => this.teclas.delete(e.code));
    window.addEventListener('blur', () => this.teclas.clear());
    alvo.addEventListener('click', () => {
      if (!this.semTrava && document.pointerLockElement !== alvo) alvo.requestPointerLock?.();
    });
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === alvo) {
        this.mouseDX += e.movementX;
        this.mouseDY += e.movementY;
      }
    });
    alvo.addEventListener('mousedown', (e) => {
      if (document.pointerLockElement === alvo && e.button === 0) this.pendentes.add('empurrar');
    });
    alvo.addEventListener(
      'wheel',
      (e) => {
        this.roda += Math.sign(e.deltaY);
        e.preventDefault();
      },
      { passive: false },
    );
  }

  get travado(): boolean {
    return document.pointerLockElement === this.alvo;
  }

  /** Chamar uma vez por frame, antes de ler os eixos. */
  atualizar(): void {
    const t = this.teclas;
    let f = (t.has('KeyW') || t.has('ArrowUp') ? 1 : 0) - (t.has('KeyS') || t.has('ArrowDown') ? 1 : 0);
    let l = (t.has('KeyD') || t.has('ArrowRight') ? 1 : 0) - (t.has('KeyA') || t.has('ArrowLeft') ? 1 : 0);
    let correr = t.has('ShiftLeft') || t.has('ShiftRight');
    this.apertouEsq = this.pendEsq;
    this.apertouDir = this.pendDir;
    this.pendEsq = this.pendDir = false;
    this.segurandoPrincipal = t.has('Space');
    this.camX = 0;
    this.camY = 0;

    const pad = navigator.getGamepads?.().find((g) => g && g.connected);
    if (pad) {
      const dz = (v: number) => (Math.abs(v) < 0.18 ? 0 : v);
      const lx = dz(pad.axes[0] ?? 0);
      const ly = dz(pad.axes[1] ?? 0);
      const rx = dz(pad.axes[2] ?? 0);
      const ry = dz(pad.axes[3] ?? 0);
      if (lx || ly || rx || ry || pad.buttons.some((b) => b.pressed)) this.usandoGamepad = true;
      if (lx || ly) {
        f = -ly;
        l = lx;
      }
      this.camX = rx * 2.6;
      this.camY = ry * 1.8;
      correr = correr || (pad.buttons[7]?.value ?? 0) > 0.3 || !!pad.buttons[10]?.pressed;
      pad.buttons.forEach((b, i) => {
        const a = BOTOES[i];
        const novo = b.pressed && !this.botoesAntes[i];
        if (a && novo) this.pendentes.add(a);
        if (novo && (i === 4 || i === 14)) this.apertouEsq = true;
        if (novo && (i === 5 || i === 15)) this.apertouDir = true;
        this.botoesAntes[i] = b.pressed;
      });
      if (pad.buttons[0]?.pressed) this.segurandoPrincipal = true;
    }
    this.frente = f;
    this.lado = l;
    this.correndo = correr;
  }

  /** Descarta ações acumuladas (ex.: ao sair de um minijogo). */
  limparAcoes(): void {
    this.pendentes.clear();
  }

  consumir(a: Acao): boolean {
    const tinha = this.pendentes.has(a);
    this.pendentes.delete(a);
    return tinha;
  }

  lerMouse(): { dx: number; dy: number; roda: number } {
    const r = { dx: this.mouseDX, dy: this.mouseDY, roda: this.roda };
    this.mouseDX = this.mouseDY = this.roda = 0;
    return r;
  }

  get temMovimento(): boolean {
    return Math.abs(this.frente) > 0.01 || Math.abs(this.lado) > 0.01;
  }
}
