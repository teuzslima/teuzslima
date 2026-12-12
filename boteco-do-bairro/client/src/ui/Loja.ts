import { AVISO_SAUDE, ITENS_LOJA, MOEDA, type ItemLoja } from '@boteco/shared';

/**
 * Balcão do mercadinho: dica "G · comprar" quando perto e painel com os produtos.
 * Teclas 1–4 compram, G/Esc fecha. Dinheiro de mentirinha (sem compra real nem saque).
 */
export class Loja {
  aberta = false;
  /** Chamado ao escolher um item; devolve a mensagem para mostrar. */
  aoComprar: (item: ItemLoja) => { ok: boolean; msg: string } = () => ({ ok: false, msg: '' });
  aoFechar: () => void = () => {};
  private dica: HTMLDivElement;
  private painel: HTMLDivElement;
  private carteiraEl: HTMLElement;
  private msgEl: HTMLElement;

  constructor(container: HTMLElement) {
    this.dica = document.createElement('div');
    this.dica.className = 'loja-dica escondido';
    this.dica.innerHTML = '<kbd>G</kbd> comprar no balcão';
    this.painel = document.createElement('div');
    this.painel.className = 'loja escondido';
    this.painel.innerHTML = `
      <div class="loja-cartao">
        <div class="loja-topo"><h2>Mercadinho Arretado</h2><span class="loja-carteira"></span></div>
        <div class="loja-itens">
          ${ITENS_LOJA.map((i, k) => `<button data-item="${i.id}"><kbd>${k + 1}</kbd><span class="loja-ico">${i.icone}</span><span class="loja-nome">${i.nome}<small>${i.detalhe}</small></span><b>${MOEDA} ${i.preco}</b></button>`).join('')}
        </div>
        <div class="loja-msg"></div>
        <div class="loja-aviso">${AVISO_SAUDE}</div>
        <small class="loja-rodape">Dinheiro de mentirinha do jogo · <kbd>G</kbd>/<kbd>Esc</kbd> fecha</small>
      </div>`;
    const camada = document.createElement('div');
    camada.className = 'loja-camada';
    camada.append(this.dica, this.painel);
    container.append(camada);
    this.carteiraEl = this.painel.querySelector('.loja-carteira')!;
    this.msgEl = this.painel.querySelector('.loja-msg')!;
    this.painel.querySelectorAll<HTMLButtonElement>('button[data-item]').forEach((b) => {
      b.addEventListener('click', () => this.escolher(b.dataset.item as ItemLoja));
    });
    window.addEventListener('keydown', (e) => {
      if (!this.aberta || e.repeat) return;
      const n = Number(e.code.replace('Digit', ''));
      if (e.code.startsWith('Digit') && n >= 1 && n <= ITENS_LOJA.length) this.escolher(ITENS_LOJA[n - 1].id);
      else if (e.code === 'Escape') this.fechar();
    });
  }

  set perto(v: boolean) {
    this.dica.classList.toggle('escondido', !v || this.aberta);
  }

  abrir(carteira: number): void {
    this.aberta = true;
    this.carteira(carteira);
    this.msgEl.textContent = 'Boa noite! Vai querer o quê?';
    this.painel.classList.remove('escondido');
    this.dica.classList.add('escondido');
    // solta o mouse para dar para clicar nos produtos
    if (document.pointerLockElement) document.exitPointerLock();
  }

  fechar(): void {
    if (!this.aberta) return;
    this.aberta = false;
    this.painel.classList.add('escondido');
    this.aoFechar();
  }

  carteira(v: number): void {
    this.carteiraEl.textContent = `${MOEDA} ${v}`;
  }

  private escolher(item: ItemLoja): void {
    const r = this.aoComprar(item);
    this.msgEl.textContent = r.msg;
    this.msgEl.classList.toggle('erro', !r.ok);
  }
}
