/**
 * Painel genérico no meio da tela (sinuca, jukebox, TV), com a mesma cara da loja.
 * Botões com `data-acao` disparam `aoAcao`; `data-tecla="1"` liga o botão a uma tecla. G/Esc fecham.
 */
export class Painel {
  aberto = false;
  /** Quem abriu (ex.: 'sinuca:bar', 'juke', 'tv'). */
  dono = '';
  aoAcao: (acao: string) => void = () => {};
  aoFechar: () => void = () => {};
  private el: HTMLDivElement;
  private html = '';
  private msgEl: HTMLElement | null = null;

  constructor(container: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'loja painel escondido';
    const camada = document.createElement('div');
    camada.className = 'loja-camada';
    camada.append(this.el);
    container.append(camada);
    this.el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b?.dataset.acao && !b.disabled) this.aoAcao(b.dataset.acao);
    });
    window.addEventListener('keydown', (e) => {
      if (!this.aberto || e.repeat || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.code === 'Escape') return this.fechar();
      const tecla = e.code.startsWith('Digit') ? e.code.slice(5) : e.code.startsWith('Key') ? e.code.slice(3) : '';
      if (!tecla) return;
      const b = this.el.querySelector<HTMLButtonElement>(`button[data-tecla="${tecla}"]`);
      if (b && !b.disabled && b.dataset.acao) {
        e.preventDefault();
        this.aoAcao(b.dataset.acao);
      }
    });
  }

  abrir(dono: string, html: string): void {
    this.aberto = true;
    this.dono = dono;
    this.html = '';
    this.mostrar(html);
    this.el.classList.remove('escondido');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  /** Redesenha só se mudou (mantém a mensagem da última ação). */
  mostrar(html: string): void {
    if (!this.aberto || html === this.html) return;
    const msg = this.msgEl?.textContent ?? '';
    const erro = this.msgEl?.classList.contains('erro') ?? false;
    this.html = html;
    this.el.innerHTML = `<div class="loja-cartao">${html}<small class="loja-rodape">Dinheiro de mentirinha · <kbd>G</kbd>/<kbd>Esc</kbd> fecha</small></div>`;
    this.msgEl = this.el.querySelector('.loja-msg');
    if (this.msgEl && msg) this.mensagem(!erro, msg);
  }

  mensagem(ok: boolean, texto: string): void {
    if (!this.msgEl) return;
    this.msgEl.textContent = texto;
    this.msgEl.classList.toggle('erro', !ok);
  }

  fechar(): void {
    if (!this.aberto) return;
    this.aberto = false;
    this.dono = '';
    this.el.classList.add('escondido');
    this.aoFechar();
  }
}

/** Escapa texto que vem de jogador (nomes) antes de pôr em HTML. */
export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
