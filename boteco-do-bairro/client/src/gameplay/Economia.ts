import {
  avancar,
  comprar,
  consumir,
  devolverCascos,
  formatarDinheiro,
  ingerir,
  novaEmbriaguez,
  novoPerfil,
  rachar,
  validarBolsa,
  validarEmbriaguez,
  type Bolsa,
  type Embriaguez,
  type EventoEmb,
  type ItemLoja,
  type LojaId,
  type Perfil,
  type Qualidade,
} from '@boteco/shared';
import type { Rede } from '../net/Rede';

export interface AvisosEconomia {
  resposta(ok: boolean, msg: string): void;
}

/**
 * Carteira, bolsa e corpo do jogador local. Duas versões com a mesma cara:
 * offline as regras de `shared` rodam aqui mesmo (e salvam no navegador);
 * online o servidor manda e aqui fica um espelho, atualizado pelas mensagens.
 * A bolsa é o mesmo objeto do Fumante/Enrolar: quem fuma e enrola mexe nela na hora
 * (para não ter atraso) e o servidor confirma em seguida.
 */
export interface Economia {
  readonly online: boolean;
  readonly perfil: Perfil;
  readonly emb: Embriaguez;
  readonly conta: number;
  comprar(loja: LojaId, item: ItemLoja, naConta: boolean, diaDeJogo: boolean): void;
  /** Bebe/come. Devolve false se não tinha. */
  usar(item: string, alvo?: string): boolean;
  fumou(): void;
  enrolarIni(): void;
  enrolarFim(q: Qualidade | null, devolver: boolean): void;
  cascos(): void;
  rachar(): void;
  pix(nome: string, centavos: number): void;
  carregar(alvo: string): void;
  /** Avança o corpo (offline). Devolve eventos de embriaguez. */
  update(dt: number): EventoEmb[];
}

/** Troca o conteúdo da bolsa sem trocar o objeto (o Fumante e o Enrolar seguram a referência). */
export function copiarBolsa(destino: Bolsa, origem: Bolsa): void {
  const v = validarBolsa(origem);
  Object.assign(destino, v);
}

const CHAVE = 'boteco.offline';

export class EconomiaLocal implements Economia {
  readonly online = false;
  readonly perfil: Perfil;
  readonly emb: Embriaguez;
  conta = 0;
  private salvarT = 0;

  constructor(
    bolsa: Bolsa,
    private avisos: AvisosEconomia,
  ) {
    let salvo: { carteira?: number; bolsa?: unknown; emb?: unknown } = {};
    try {
      salvo = JSON.parse(localStorage.getItem(CHAVE) ?? '{}');
    } catch {
      /* começa do zero */
    }
    const p = novoPerfil();
    if (salvo.bolsa) copiarBolsa(bolsa, salvo.bolsa as Bolsa);
    this.perfil = { carteira: typeof salvo.carteira === 'number' ? Math.max(0, Math.round(salvo.carteira)) : p.carteira, bolsa };
    this.emb = validarEmbriaguez(salvo.emb ?? novaEmbriaguez());
  }

  private salvar(): void {
    localStorage.setItem(CHAVE, JSON.stringify({ carteira: this.perfil.carteira, bolsa: this.perfil.bolsa, emb: this.emb }));
  }

  comprar(loja: LojaId, item: ItemLoja, naConta: boolean, diaDeJogo: boolean): void {
    const r = comprar(this.perfil, loja, item, { diaDeJogo, naConta, contaAtual: this.conta });
    if (r.ok && naConta) this.conta += r.preco;
    this.avisos.resposta(r.ok, r.msg);
    this.salvar();
  }
  usar(item: string, alvo?: string): boolean {
    if (alvo) {
      this.avisos.resposta(false, 'Não tem ninguém aqui pra levar água.');
      return false;
    }
    const r = consumir(this.perfil, item);
    if (!r.ok || !r.item) {
      this.avisos.resposta(false, r.msg);
      return false;
    }
    ingerir(this.emb, r.item);
    this.salvar();
    return true;
  }
  fumou(): void {
    this.salvar();
  }
  enrolarIni(): void {
    this.salvar();
  }
  enrolarFim(): void {
    this.salvar();
  }
  /** M5 (offline): salário, gorjeta, multa e o que se compra do carrinho. */
  ganhar(valor: number): void {
    this.perfil.carteira += valor;
    this.salvar();
  }
  gastar(valor: number): boolean {
    if (this.perfil.carteira < valor) return false;
    this.perfil.carteira -= valor;
    this.salvar();
    return true;
  }
  receberItem(item: string): void {
    this.perfil.bolsa.itens[item] = (this.perfil.bolsa.itens[item] ?? 0) + 1;
    this.salvar();
  }
  cascos(): void {
    const r = devolverCascos(this.perfil);
    this.avisos.resposta(r.ok, r.ok ? `${r.msg} +${formatarDinheiro(r.valor)}` : r.msg);
    this.salvar();
  }
  rachar(): void {
    if (this.conta <= 0) return this.avisos.resposta(false, 'A conta tá zerada.');
    const r = rachar(this.conta, [this.perfil.carteira]);
    this.perfil.carteira -= r.pagos[0];
    const pago = this.conta - r.resto;
    this.conta = r.resto;
    this.avisos.resposta(true, `Pagou a conta sozinho: ${formatarDinheiro(pago)}.${r.resto ? ` Ficou pendurado ${formatarDinheiro(r.resto)}.` : ''}`);
    this.salvar();
  }
  pix(): void {
    this.avisos.resposta(false, 'Pix só com a turma na sala.');
  }
  carregar(): void {
    /* sozinho não tem quem carregar */
  }
  update(dt: number): EventoEmb[] {
    const ev = avancar(this.emb, dt);
    this.salvarT += dt;
    if (this.salvarT > 10 || ev.length) {
      this.salvarT = 0;
      this.salvar();
    }
    return ev;
  }
}

/** Espelho do servidor. A embriaguez vem do estado da sala (o servidor é quem conta o tempo). */
export class EconomiaRede implements Economia {
  readonly online = true;
  readonly perfil: Perfil;
  readonly emb = novaEmbriaguez();
  private apagadoAntes = false;

  constructor(
    private rede: Rede,
    bolsa: Bolsa,
  ) {
    this.perfil = { carteira: 0, bolsa };
  }

  get conta(): number {
    return this.rede.conta;
  }

  /** Chegou carteira/bolsa do servidor. */
  receberPerfil(carteira: number, bolsa: Bolsa): void {
    this.perfil.carteira = carteira;
    copiarBolsa(this.perfil.bolsa, bolsa);
  }

  comprar(loja: LojaId, item: ItemLoja, naConta: boolean): void {
    this.rede.comprar(loja, item, naConta);
  }
  usar(item: string, alvo?: string): boolean {
    if (!alvo && (this.perfil.bolsa.itens[item] ?? 0) <= 0) return false;
    this.rede.usar(item, alvo);
    // espelho otimista (o servidor confirma com o perfil)
    if (!alvo) consumir(this.perfil, item);
    else this.perfil.bolsa.itens.agua = Math.max(0, (this.perfil.bolsa.itens.agua ?? 0) - 1);
    return true;
  }
  fumou(): void {
    this.rede.fumar();
  }
  enrolarIni(): void {
    this.rede.enrolarIni();
  }
  enrolarFim(q: Qualidade | null, devolver: boolean): void {
    this.rede.enrolarFim(q, devolver);
  }
  cascos(): void {
    this.rede.cascos();
  }
  rachar(): void {
    this.rede.rachar();
  }
  pix(nome: string, centavos: number): void {
    this.rede.pix(nome, centavos);
  }
  carregar(alvo: string): void {
    this.rede.carregar(alvo);
  }
  /** Lê do estado da sala. Os eventos de apagar/acordar vêm por `efeito`; aqui só um reforço. */
  update(): EventoEmb[] {
    const j = this.rede.pronto ? this.rede.jogadores.get(this.rede.meuId) : undefined;
    if (!j) return [];
    this.emb.teor = j.teor;
    this.emb.ressaca = j.ressaca;
    this.emb.apagado = j.apagado ? 1 : 0;
    const ev: EventoEmb[] = [];
    if (j.apagado && !this.apagadoAntes) ev.push('apagou');
    if (!j.apagado && this.apagadoAntes) ev.push('acordou');
    this.apagadoAntes = j.apagado;
    return ev;
  }
}

