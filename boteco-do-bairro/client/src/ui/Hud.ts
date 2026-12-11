import { BAIRRO_NOME, formatClock } from '@boteco/shared';

const CONTROLES_TECLADO = [
  ['WASD', 'andar'],
  ['Shift', 'correr'],
  ['Espaço', 'pular / levantar'],
  ['E ou clique', 'empurrar'],
  ['F', 'se jogar no chão'],
  ['1', 'acenar'],
  ['2', 'dançar'],
  ['Mouse', 'câmera · roda = zoom'],
  ['H', 'mostrar/esconder ajuda'],
  ['Esc', 'soltar o mouse'],
];
const CONTROLES_PAD = [
  ['Analógico esq.', 'andar'],
  ['RT', 'correr'],
  ['A', 'pular / levantar'],
  ['X', 'empurrar'],
  ['B', 'se jogar no chão'],
  ['LB / Y', 'acenar / dançar'],
  ['Analógico dir.', 'câmera'],
];

/** HUD em HTML por cima do canvas. */
export class Hud {
  private raiz: HTMLDivElement;
  private relogio: HTMLSpanElement;
  private ajuda: HTMLDivElement;
  private dica: HTMLDivElement;
  private fps: HTMLDivElement;
  private entrada: HTMLDivElement;
  private quadros = 0;
  private acumulado = 0;
  private padAntes = false;

  constructor(container: HTMLElement) {
    this.raiz = document.createElement('div');
    this.raiz.className = 'hud';
    this.raiz.innerHTML = `
      <div class="hud-topo">
        <div class="hud-logo">BOTECO <span>do</span> BAIRRO</div>
        <div class="hud-local">${BAIRRO_NOME} · <span class="hud-relogio"></span></div>
      </div>
      <div class="hud-ajuda"></div>
      <div class="hud-dica"></div>
      <div class="hud-fps"></div>
      <div class="hud-entrada">
        <div class="cartao">
          <h1>BOTECO <span>do</span> BAIRRO</h1>
          <p>Noite de sexta no ${BAIRRO_NOME}. Bora dar um rolê.</p>
          <button>Clique para entrar no bairro</button>
          <small>Marco 1 · um jogador · multiplayer chega no M2</small>
        </div>
      </div>`;
    container.appendChild(this.raiz);
    this.relogio = this.raiz.querySelector('.hud-relogio')!;
    this.ajuda = this.raiz.querySelector('.hud-ajuda')!;
    this.dica = this.raiz.querySelector('.hud-dica')!;
    this.fps = this.raiz.querySelector('.hud-fps')!;
    this.entrada = this.raiz.querySelector('.hud-entrada')!;
    this.montarAjuda(false);
  }

  private montarAjuda(pad: boolean): void {
    const lista = pad ? CONTROLES_PAD : CONTROLES_TECLADO;
    this.ajuda.innerHTML = `<h3>Controles</h3>` + lista.map(([k, v]) => `<div><kbd>${k}</kbd><span>${v}</span></div>`).join('');
  }

  /** Chamado quando a tela de entrada deve sumir (mouse travado ou gamepad ativo). */
  set emJogo(v: boolean) {
    this.entrada.classList.toggle('escondido', v);
  }

  get elementoEntrada(): HTMLElement {
    return this.entrada;
  }

  alternarAjuda(): void {
    this.ajuda.classList.toggle('escondido');
  }

  alternarFps(): void {
    this.fps.classList.toggle('visivel');
  }

  atualizar(dt: number, minutoDoDia: number, dica: string | null, usandoPad: boolean): void {
    this.relogio.textContent = formatClock(minutoDoDia);
    this.dica.textContent = dica ?? '';
    this.dica.classList.toggle('visivel', !!dica);
    if (usandoPad !== this.padAntes) {
      this.padAntes = usandoPad;
      this.montarAjuda(usandoPad);
    }
    this.quadros++;
    this.acumulado += dt;
    if (this.acumulado >= 0.5) {
      this.fps.textContent = `${Math.round(this.quadros / this.acumulado)} fps`;
      this.quadros = 0;
      this.acumulado = 0;
    }
  }
}
