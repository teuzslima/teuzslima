import { LOJAS, MOEDA, ehConsumivel, formatarDinheiro, nomeItem, precoItem, type Bolsa, type ItemLoja, type LojaId } from '@boteco/shared';

export interface EstadoLoja {
  carteira: number;
  diaDeJogo: boolean;
  /** Conta da mesa (bar), em centavos. */
  conta: number;
  bolsa: Bolsa;
}

/** Quanto do item já tem na bolsa (para mostrar no botão). */
function naBolsa(b: Bolsa, id: ItemLoja): number {
  if (ehConsumivel(id)) return b.itens[id] ?? 0;
  if (id === 'maco') return b.cigarros;
  if (id === 'tabaco') return b.tabaco;
  if (id === 'sedas') return b.sedas;
  return b.isqueiro ? 1 : 0;
}

/**
 * Balcão de loja (Mercadinho e bar do Sêo Zé): dica "G · comprar" quando perto e painel com os produtos.
 * Teclas 1–8 compram, P alterna "pendurar na conta" (bar), G/Esc fecha.
 * Dinheiro de mentirinha do jogo (B$): não existe compra real nem saque.
 */
export class Loja {
  aberta = false;
  loja: LojaId = 'mercadinho';
  aoComprar: (loja: LojaId, item: ItemLoja, naConta: boolean) => void = () => {};
  aoCascos: () => void = () => {};
  aoRachar: () => void = () => {};
  aoFechar: () => void = () => {};
  private naConta = false;
  private dica: HTMLDivElement;
  private painel: HTMLDivElement;
  private msgEl!: HTMLElement;
  private desenhado = '';
  private estado: EstadoLoja | null = null;

  constructor(container: HTMLElement) {
    this.dica = document.createElement('div');
    this.dica.className = 'loja-dica escondido';
    this.painel = document.createElement('div');
    this.painel.className = 'loja escondido';
    const camada = document.createElement('div');
    camada.className = 'loja-camada';
    camada.append(this.dica, this.painel);
    container.append(camada);
    this.painel.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      if (b.dataset.item) this.aoComprar(this.loja, b.dataset.item as ItemLoja, this.naConta);
      else if (b.dataset.acao === 'cascos') this.aoCascos();
      else if (b.dataset.acao === 'rachar') this.aoRachar();
      else if (b.dataset.acao === 'conta') this.alternarConta();
      else if (b.dataset.acao === 'fechar') this.fechar();
    });
    window.addEventListener('keydown', (e) => {
      if (!this.aberta || e.repeat || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      const itens = LOJAS[this.loja].itens;
      const n = Number(e.code.replace('Digit', ''));
      if (e.code.startsWith('Digit') && n >= 1 && n <= itens.length) this.aoComprar(this.loja, itens[n - 1].id, this.naConta);
      else if (e.code === 'KeyP' && LOJAS[this.loja].conta) this.alternarConta();
      else if (e.code === 'KeyV') this.aoCascos();
      else if (e.code === 'KeyX' && LOJAS[this.loja].conta) this.aoRachar();
      else if (e.code === 'Escape') this.fechar();
    });
  }

  /** Balcão ao alcance (ou null): mostra a dica. */
  set perto(l: LojaId | null) {
    if (l) this.dica.innerHTML = `<kbd>G</kbd> comprar · ${LOJAS[l].nome}`;
    this.dica.classList.toggle('escondido', !l || this.aberta);
  }

  abrir(loja: LojaId, estado: EstadoLoja): void {
    this.aberta = true;
    this.loja = loja;
    this.naConta = false;
    this.desenhado = '';
    this.atualizar(estado);
    this.mensagem(true, loja === 'bar' ? 'Sêo Zé: "Diga, meu rei. Vai o quê?"' : loja === 'xe' ? 'Hoje tem banda! Pede aí no balcão.' : loja === 'pelox' ? 'Conveniência 24h. Vai abastecer o quê?' : 'Boa noite! Vai querer o quê?');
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

  mensagem(ok: boolean, texto: string): void {
    if (!this.msgEl) return;
    this.msgEl.textContent = texto;
    this.msgEl.classList.toggle('erro', !ok);
  }

  private alternarConta(): void {
    this.naConta = !this.naConta;
    this.desenhado = '';
    if (this.estado) this.atualizar(this.estado);
  }

  /** Redesenha se algo mudou (preço da hora do jogo, carteira, bolsa, conta). */
  atualizar(e: EstadoLoja): void {
    this.estado = e;
    if (!this.aberta) return;
    const def = LOJAS[this.loja];
    const cascos = e.bolsa.itens.casco ?? 0;
    const chave = JSON.stringify([this.loja, e.carteira, e.diaDeJogo, e.conta, e.bolsa, this.naConta]);
    if (chave === this.desenhado) return;
    this.desenhado = chave;
    const msgAntes = this.msgEl?.textContent ?? '';
    const erroAntes = this.msgEl?.classList.contains('erro') ?? false;

    const itens = def.itens
      .map((it, k) => {
        const n = nomeItem(it.id);
        const preco = precoItem(this.loja, it.id, e.diaDeJogo)!;
        const subiu = preco > it.preco;
        const tem = naBolsa(e.bolsa, it.id);
        return `<button data-item="${it.id}"><kbd>${k + 1}</kbd><span class="loja-ico">${n.icone}</span><span class="loja-nome">${n.nome}<small>${n.detalhe}${tem ? ` · tem ${tem}` : ''}</small></span><b${subiu ? ' class="subiu" title="Preço de dia de jogo"' : ''}>${formatarDinheiro(preco)}</b></button>`;
      })
      .join('');
    const conta = def.conta
      ? `<div class="loja-conta">
          <button data-acao="conta" class="${this.naConta ? 'ligado' : ''}"><kbd>P</kbd> Pendurar na conta da mesa: <b>${this.naConta ? 'sim' : 'não'}</b></button>
          <button data-acao="rachar" ${e.conta > 0 ? '' : 'disabled'}><kbd>X</kbd> Rachar a conta (${formatarDinheiro(e.conta)})</button>
        </div>`
      : '';
    this.painel.innerHTML = `
      <div class="loja-cartao">
        <div class="loja-topo"><h2>${def.nome}</h2><span class="loja-carteira" title="Dinheiro de mentirinha">${formatarDinheiro(e.carteira)}</span></div>
        ${e.diaDeJogo && this.loja === 'bar' ? '<div class="loja-jogo">📺 Hora do jogo da Taça do Bairro: cerveja e espetinho mais caros!</div>' : ''}
        <div class="loja-msg"></div>
        <div class="loja-itens">${itens}</div>
        ${conta}
        <button data-acao="cascos" class="loja-cascos" ${cascos > 0 ? '' : 'disabled'}><kbd>V</kbd> Devolver cascos (${cascos})</button>
        <div class="loja-aviso">${def.avisos.join('<br>')}</div>
        <small class="loja-rodape">Dinheiro de mentirinha (${MOEDA}) · sem compra real · <kbd>G</kbd>/<kbd>Esc</kbd> fecha</small>
      </div>`;
    this.msgEl = this.painel.querySelector('.loja-msg')!;
    this.mensagem(!erroAntes, msgAntes);
  }
}
