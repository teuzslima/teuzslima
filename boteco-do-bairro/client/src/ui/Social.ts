import * as THREE from 'three';
import { CHAT_MAX, SALA } from '@boteco/shared';

interface Etiqueta {
  el: HTMLDivElement;
  nome: HTMLDivElement;
  balao: HTMLDivElement;
  balaoT: number;
  visto: boolean;
}

const BALAO_TEMPO = 6;
const LOG_MAX = 7;

/**
 * Camada social do HUD: nome em cima de cada boneco, balão de fala, chat (Enter) e o painel da sala.
 * Todo texto entra por textContent (nunca innerHTML) — o chat vem de outras pessoas.
 */
export class Social {
  private raiz: HTMLDivElement;
  private etiquetas = new Map<string, Etiqueta>();
  private log: HTMLDivElement;
  private caixa: HTMLDivElement;
  private campo: HTMLInputElement;
  private salaEl: HTMLDivElement;
  private salaNome: HTMLSpanElement;
  private salaQtd: HTMLSpanElement;
  private _v = new THREE.Vector3();
  /** Digitando no chat (o jogo deve ignorar as teclas). */
  digitando = false;
  aoEnviar: (texto: string) => void = () => {};

  constructor(container: HTMLElement) {
    this.raiz = document.createElement('div');
    this.raiz.className = 'social';
    this.raiz.innerHTML = `
      <div class="social-etiquetas"></div>
      <div class="chat">
        <div class="chat-log"></div>
        <div class="chat-caixa escondido"><input maxlength="${CHAT_MAX}" placeholder="Fala aí… (Enter manda, Esc cancela)" /></div>
      </div>
      <div class="sala escondido">
        <div><span class="sala-ponto"></span> Sala <b class="sala-nome"></b> · <span class="sala-qtd"></span>/${SALA.maxJogadores}</div>
        <button class="sala-copiar">copiar convite</button>
      </div>`;
    container.appendChild(this.raiz);
    this.log = this.raiz.querySelector('.chat-log')!;
    this.caixa = this.raiz.querySelector('.chat-caixa')!;
    this.campo = this.raiz.querySelector('.chat-caixa input')!;
    this.salaEl = this.raiz.querySelector('.sala')!;
    this.salaNome = this.raiz.querySelector('.sala-nome')!;
    this.salaQtd = this.raiz.querySelector('.sala-qtd')!;
    this.raiz.querySelector('.sala-copiar')!.addEventListener('click', () => this.copiarConvite());

    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Enter' && e.code !== 'NumpadEnter') return;
      if (!this.digitando && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
        this.abrir();
      }
    });
    this.campo.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        const t = this.campo.value.trim();
        if (t) this.aoEnviar(t);
        this.fechar();
      } else if (e.code === 'Escape') this.fechar();
    });
    this.campo.addEventListener('blur', () => this.fechar());
  }

  private abrir(): void {
    this.digitando = true;
    this.caixa.classList.remove('escondido');
    this.campo.value = '';
    this.campo.focus();
  }

  private fechar(): void {
    if (!this.digitando) return;
    this.digitando = false;
    this.caixa.classList.add('escondido');
    this.campo.blur();
  }

  /** Mostra o painel da sala (conectado). */
  sala(nome: string | null, qtd = 1): void {
    this.salaEl.classList.toggle('escondido', nome === null);
    if (nome === null) return;
    this.salaNome.textContent = nome;
    this.salaQtd.textContent = String(qtd);
  }

  private copiarConvite(): void {
    const url = location.href;
    navigator.clipboard?.writeText(url).then(
      () => this.sistema('Convite copiado! Manda pra turma.'),
      () => this.sistema(`Convite: ${url}`),
    );
  }

  /** Linha no log do chat. */
  mensagem(nome: string, texto: string, minha = false): void {
    const l = document.createElement('div');
    l.className = 'chat-linha' + (minha ? ' minha' : '');
    const n = document.createElement('b');
    n.textContent = nome + ': ';
    const t = document.createElement('span');
    t.textContent = texto;
    l.append(n, t);
    this.adicionarLinha(l);
  }

  sistema(texto: string): void {
    const l = document.createElement('div');
    l.className = 'chat-linha sistema';
    l.textContent = texto;
    this.adicionarLinha(l);
  }

  private adicionarLinha(l: HTMLDivElement): void {
    this.log.appendChild(l);
    while (this.log.children.length > LOG_MAX) this.log.firstChild!.remove();
    setTimeout(() => l.classList.add('velha'), 12000);
  }

  /** Balão de fala em cima de alguém. */
  falar(id: string, texto: string): void {
    const e = this.etiquetas.get(id);
    if (!e) return;
    e.balao.textContent = texto;
    e.balaoT = BALAO_TEMPO;
    e.balao.classList.add('visivel');
  }

  /** Começa um quadro de etiquetas: chame `etiqueta` para cada boneco e depois `fimQuadro`. */
  inicioQuadro(): void {
    for (const e of this.etiquetas.values()) e.visto = false;
  }

  etiqueta(id: string, nome: string, topo: THREE.Vector3, cam: THREE.Camera, dt: number, ehVoce = false): void {
    let e = this.etiquetas.get(id);
    if (!e) {
      const el = document.createElement('div');
      el.className = 'etiqueta' + (ehVoce ? ' voce' : '');
      const balao = document.createElement('div');
      balao.className = 'balao';
      const n = document.createElement('div');
      n.className = 'nome';
      el.append(balao, n);
      this.raiz.querySelector('.social-etiquetas')!.appendChild(el);
      e = { el, nome: n, balao, balaoT: 0, visto: true };
      this.etiquetas.set(id, e);
    }
    e.visto = true;
    if (e.nome.textContent !== nome) e.nome.textContent = nome;
    e.nome.style.display = ehVoce ? 'none' : '';
    if (e.balaoT > 0) {
      e.balaoT -= dt;
      if (e.balaoT <= 0) e.balao.classList.remove('visivel');
    }
    const v = this._v.copy(topo).project(cam);
    const dist = cam.position.distanceTo(topo);
    const fora = v.z > 1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2 || dist > 40;
    e.el.style.display = fora || (ehVoce && e.balaoT <= 0) ? 'none' : '';
    if (fora) return;
    const x = (v.x * 0.5 + 0.5) * innerWidth;
    const y = (-v.y * 0.5 + 0.5) * innerHeight;
    const s = THREE.MathUtils.clamp(9 / Math.max(dist, 1), 0.55, 1.1);
    e.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${s.toFixed(3)})`;
  }

  fimQuadro(): void {
    for (const [id, e] of this.etiquetas)
      if (!e.visto) {
        e.el.remove();
        this.etiquetas.delete(id);
      }
  }
}
