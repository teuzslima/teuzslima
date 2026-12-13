import { AVISO_SAUDE, BAIRRO_NOME, DEF_CONSUMIVEIS, FASES, ehConsumivel, formatClock, formatarDinheiro, type Bolsa, type FaseEmb, type Fumando } from '@boteco/shared';

const CONTROLES_TECLADO = [
  ['WASD', 'andar'],
  ['Shift', 'correr'],
  ['Espaço', 'pular / levantar'],
  ['E ou clique', 'empurrar'],
  ['F', 'se jogar no chão'],
  ['1', 'acenar'],
  ['2 · 3', 'dançar · brindar'],
  ['4 · 5', 'sentar · deitar'],
  ['Enter', 'conversar'],
  ['C', 'acender / jogar fora o cigarro'],
  ['R', 'enrolar tabaco na seda'],
  ['G', 'balcão · sinuca · jukebox · TV · carregar amigo'],
  ['Sinuca: mouse/A·D', 'mirar · segure Espaço = força'],
  ['Q', 'trocar o que está na mão'],
  ['V', 'beber/comer · água na cara de quem apagou'],
  ['T', 'trabalho: bater ponto, pedidos, ronda, carrinho'],
  ['/pix Nome 10', 'mandar dinheiro de mentirinha'],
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
  ['LB / Y / RB', 'acenar / dançar / brindar'],
  ['D-pad ← / →', 'sentar / deitar'],
  ['D-pad ↑', 'acender / jogar fora o cigarro'],
  ['D-pad ↓', 'enrolar tabaco na seda'],
  ['Back / Select', 'balcão · sinuca · jukebox · TV · amigo'],
  ['Sinuca: analóg. dir.', 'mirar · segure A = força'],
  ['Start / R3', 'trocar item / beber'],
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
  private toastEl: HTMLDivElement;
  private bolsaEl: HTMLDivElement;
  private embEl: HTMLDivElement;
  private jogoEl: HTMLDivElement;
  private apagadoEl: HTMLDivElement;
  private sinucaEl!: HTMLDivElement;
  private forcaEl!: HTMLDivElement;
  private sinucaAntes = '';
  private embAntes = '';
  private toastT = 0;
  private ajudaT = 0;
  private bolsaAntes = '';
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
      <div class="hud-toast"></div>
      <div class="hud-bolsa"></div>
      <div class="hud-emb escondido"></div>
      <div class="hud-sinuca escondido"></div>
      <div class="hud-forca escondido"><span>Força</span><i><b></b></i></div>
      <div class="hud-jogo escondido">📺 Hora do jogo no bar · Taça do Bairro</div>
      <div class="hud-entrada">
        <div class="cartao">
          <h1>BOTECO <span>do</span> BAIRRO</h1>
          <p>Noite de sexta no ${BAIRRO_NOME}. Bora dar um rolê.</p>
          <label for="nome-jogador">Seu apelido</label>
          <input id="nome-jogador" maxlength="16" autocomplete="off" spellcheck="false" />
          <div class="sala-info"></div>
          <button>Entrar no bairro</button>
          <small>Marco 4 · até 8 amigos por sala · jogo 18+ · dinheiro de mentirinha</small>
        </div>
      </div>`;
    container.appendChild(this.raiz);
    this.relogio = this.raiz.querySelector('.hud-relogio')!;
    this.ajuda = this.raiz.querySelector('.hud-ajuda')!;
    this.dica = this.raiz.querySelector('.hud-dica')!;
    this.fps = this.raiz.querySelector('.hud-fps')!;
    this.entrada = this.raiz.querySelector('.hud-entrada')!;
    this.toastEl = this.raiz.querySelector('.hud-toast')!;
    this.bolsaEl = this.raiz.querySelector('.hud-bolsa')!;
    this.embEl = this.raiz.querySelector('.hud-emb')!;
    this.jogoEl = this.raiz.querySelector('.hud-jogo')!;
    this.sinucaEl = this.raiz.querySelector('.hud-sinuca')!;
    this.forcaEl = this.raiz.querySelector('.hud-forca')!;
    this.apagadoEl = document.createElement('div');
    this.apagadoEl.className = 'apagado-tela';
    this.apagadoEl.innerHTML = 'Zzz… apagou.<small>Alguém pode te carregar (G) ou jogar água na sua cara (V). Ou espere passar.</small>';
    container.appendChild(this.apagadoEl);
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

  get campoNome(): HTMLInputElement {
    return this.entrada.querySelector('#nome-jogador')!;
  }

  /** Texto da sala na tela de entrada (sem HTML de terceiros: o código da sala é validado). */
  infoSala(sala: string, estado: string): void {
    const el = this.entrada.querySelector('.sala-info')!;
    el.textContent = '';
    const b = document.createElement('b');
    b.textContent = sala;
    el.append('Sala ', b, ` · ${estado}`);
  }

  /** Mensagem rápida no topo da tela. */
  toast(msg: string): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('visivel');
    this.toastT = 2.8;
  }

  /** Painel da bolsa: carteira, fumo, o que está na mão e cascos. */
  bolsa(b: Bolsa, fumo: Fumando | null, carteira: number, mao: string): void {
    const perf = b.enrolados.filter((q) => q === 'perfeito').length;
    const estado = fumo ? `<div class="bolsa-fumando">🚬 fumando ${fumo.tipo === 'enrolado' ? `enrolado (${fumo.qualidade})` : 'cigarro'} · ${Math.max(0, Math.round(fumo.restante * 100))}%</div>` : '';
    const def = ehConsumivel(mao) ? DEF_CONSUMIVEIS[mao] : null;
    const naMao = def ? `<div class="bolsa-mao">${def.icone} ${def.nome} ×${b.itens[mao] ?? 0} <small>· V usa · Q troca</small></div>` : '';
    const cascos = b.itens.casco ?? 0;
    const html = `${estado}${naMao}
      <div class="bolsa-itens">
        <span title="Carteira (dinheiro de mentirinha)" class="bolsa-carteira"><b>${formatarDinheiro(carteira)}</b></span>
        <span title="Maço de cigarro">🚬 <b>${b.cigarros}</b></span>
        <span title="Tabaco (porções)">🍂 <b>${b.tabaco}</b></span>
        <span title="Seda">📜 <b>${b.sedas}</b></span>
        <span title="Enrolados prontos">🌀 <b>${b.enrolados.length}</b>${perf ? ` <i>(${perf}★)</i>` : ''}</span>
        <span title="Isqueiro">${b.isqueiro ? '🔥' : '—'}</span>
        ${cascos ? `<span title="Cascos para devolver no balcão">🫙 <b>${cascos}</b></span>` : ''}
      </div>
      <div class="bolsa-aviso">${AVISO_SAUDE}</div>`;
    if (html !== this.bolsaAntes) {
      this.bolsaAntes = html;
      this.bolsaEl.innerHTML = html;
    }
  }

  /** Medidor de embriaguez (só aparece quando bebeu ou está de ressaca). */
  embriaguez(teor: number, f: FaseEmb, ressaca: number): void {
    const def = FASES.find((x) => x.fase === f);
    const mostrar = teor > 0.02 || ressaca > 0.05 || f === 'apagado';
    let html = '';
    if (mostrar) {
      const nome = f === 'apagado' ? 'Apagado' : (def?.nome ?? '');
      const dica = f === 'apagado' ? 'Zzz…' : ressaca > 0.05 && teor < 0.15 ? 'Ressaca: água e comida ajudam.' : (def?.dica ?? '');
      html = `<div class="emb-topo"><span>🍺 ${nome}</span>${ressaca > 0.05 ? '<span title="Ressaca">🤕</span>' : ''}</div>
        <div class="emb-barra"><i style="width:${Math.round(Math.min(1, teor) * 100)}%"></i></div>
        <div class="emb-dica">${dica}</div>`;
    }
    if (html !== this.embAntes) {
      this.embAntes = html;
      this.embEl.innerHTML = html;
      this.embEl.classList.toggle('escondido', !mostrar);
    }
    this.apagadoEl.classList.toggle('visivel', f === 'apagado');
  }

  set horaDoJogo(v: boolean) {
    this.jogoEl.classList.toggle('escondido', !v);
  }

  /** Placar da sinuca perto (HTML já escapado) ou null. */
  sinuca(html: string | null): void {
    if ((html ?? '') === this.sinucaAntes) return;
    this.sinucaAntes = html ?? '';
    this.sinucaEl.innerHTML = html ?? '';
    this.sinucaEl.classList.toggle('escondido', !html);
  }

  /** Barra de força da tacada (0..1) ou null. */
  forca(f: number | null): void {
    this.forcaEl.classList.toggle('escondido', f === null);
    if (f !== null) (this.forcaEl.querySelector('b') as HTMLElement).style.width = `${Math.round(f * 100)}%`;
  }

  alternarAjuda(): void {
    this.ajudaT = -1;
    this.ajuda.classList.toggle('escondido');
  }

  alternarFps(): void {
    this.fps.classList.toggle('visivel');
  }

  atualizar(dt: number, minutoDoDia: number, dica: string | null, usandoPad: boolean): void {
    this.relogio.textContent = formatClock(minutoDoDia);
    // a ajuda some sozinha depois de um tempo jogando (H traz de volta)
    if (this.ajudaT >= 0 && !this.entrada.classList.contains('escondido')) {
      /* ainda na tela de entrada */
    } else if (this.ajudaT >= 0) {
      this.ajudaT += dt;
      if (this.ajudaT > 25) {
        this.ajudaT = -1;
        this.ajuda.classList.add('escondido');
        this.toast('Aperte H para ver os controles de novo');
      }
    }
    this.dica.textContent = dica ?? '';
    this.dica.classList.toggle('visivel', !!dica);
    if (usandoPad !== this.padAntes) {
      this.padAntes = usandoPad;
      this.montarAjuda(usandoPad);
    }
    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0) this.toastEl.classList.remove('visivel');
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
