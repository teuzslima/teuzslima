/**
 * Expediente (M5): os NPCs do bairro e o quadro de tarefas dos empregos.
 * O mesmo código roda no servidor (autoridade) e no modo offline do cliente.
 * Dinheiro, itens e acordar jogador passam pelos ganchos (quem chama decide como guardar).
 */
import {
  ALCANCE_TRABALHO,
  CARGA_AVIAOZINHO,
  COM_ARTIGO,
  MULTA_AVIAOZINHO,
  TEMPO_XADREZ,
  CHANCE_DENUNCIA,
  DURACAO_LICENCA,
  EMPREGOS,
  IDS_EMPREGOS,
  MARGEM_AMBULANTE,
  MINIJOGO_MIN_MS,
  MULTA_SEM_LICENCA,
  PEDIDOS_GARCOM,
  PRECO_LICENCA,
  PRODUTOS,
  bonusNivel,
  fala,
  pagamentoAcalmar,
  pagamentoServir,
  produto,
  sequenciaAcalmar,
  type EmpregoId,
  type Minijogo,
  type PedidoGarcom,
} from './empregos';
import { DEF_CONSUMIVEIS, LOJAS, formatarDinheiro, lojaPerto, noBar, type Consumivel } from './itens';
import { FAROL, PERGOLA, PRACA } from './layout';
import { mulberry32 } from './sinuca';

export type EstadoNpc = 'andando' | 'parado' | 'sentado' | 'indoBrigar' | 'discutindo' | 'indoDormir' | 'dormindo' | 'indoComprar' | 'comprando' | 'indoEsperar' | 'esperando';

export interface Npc {
  id: number;
  nome: string;
  /** Semente da aparência. */
  seed: number;
  tipo: 'fregues' | 'passante';
  x: number;
  z: number;
  yaw: number;
  estado: EstadoNpc;
  fala: string;
  falaAte: number;
  alvo: { x: number; z: number } | null;
  /** Cronômetro do comportamento atual (s). */
  t: number;
  /** O que quer: bebida (freguês) ou produto do carrinho. */
  quer: string;
  /** Lugar fixo: cadeira do freguês ou banco onde dorme. */
  lugar: { x: number; z: number; yaw: number } | null;
  vendedor: string;
}

export type TipoTarefa = 'servir' | 'confusao' | 'acordar' | 'entrega' | 'denuncia';

export interface Tarefa {
  id: number;
  tipo: TipoTarefa;
  emprego: EmpregoId;
  x: number;
  z: number;
  criada: number;
  item: PedidoGarcom | '';
  npcs: number[];
  /** Jogador que pediu (servir) ou que apagou (acordar). */
  jogador: string;
  cliente: string;
  /** Garçom que já tirou a bebida. */
  pega: string;
}

export interface Trabalhador {
  emprego: EmpregoId | null;
  xp: Record<EmpregoId, number>;
  licencaAte: number;
  bandeja: { tarefa: number; item: PedidoGarcom; qualidade: number } | null;
  mini: { tipo: Minijogo; tarefa: number; inicio: number; seq: string[] } | null;
  advertencias: number;
  bloqueadoAte: number;
  fiscalizadoEm: number;
  ganho: number;
  /** Aviãozinho: encomendas no bolso, até quando fica no xadrez e quantas vezes já foi pego. */
  carga: number;
  detidoAte: number;
  passagens: number;
}

export interface PessoaCtx {
  id: string;
  nome: string;
  x: number;
  z: number;
  apagado: boolean;
}

export interface GanchosExpediente {
  pagar(id: string, valor: number, motivo: string): void;
  /** Tira da carteira; false se não tem. */
  cobrar(id: string, valor: number, motivo: string): boolean;
  darItem(id: string, item: Consumivel): void;
  /** Acorda um jogador apagado (a guarda chegou). */
  acordar(id: string): void;
  responder(id: string, ok: boolean, msg: string): void;
  /** Chamado no rádio para quem está de serviço naquele emprego. */
  radio(emprego: EmpregoId, texto: string): void;
  /** Mudou o emprego, o XP ou a licença (salvar e mandar o perfil). */
  mudou(id: string): void;
  /** Foi detido (vai para o xadrez) ou foi solto. */
  detido?(id: string, preso: boolean): void;
}

export interface Resumo {
  tarefas: Tarefa[];
  trabalhadores: Record<string, { emprego: EmpregoId | null; bandeja: string; licenca: boolean }>;
}

// ───────────── mapa dos NPCs ─────────────

const longe = (x: number, z: number, cx: number, cz: number, r: number) => Math.hypot(x - cx, z - cz) > r;

/** Pontos de caminhada: calçadas e a praça (longe do farol, da pérgola e das mesas). */
export const CAMINHOS: { x: number; z: number }[] = (() => {
  const out: { x: number; z: number }[] = [];
  for (let x = -38; x <= 40; x += 6) {
    out.push({ x, z: 5.6 });
    out.push({ x, z: -5.6 });
  }
  for (let x = PRACA.x0 + 2; x <= PRACA.x1 - 2; x += 3.5)
    for (let z = PRACA.z0 + 1.5; z <= PRACA.z1 - 1.5; z += 3.5)
      if (longe(x, z, FAROL.x, FAROL.z, FAROL.raioBase + 1.6) && longe(x, z, PERGOLA.x, PERGOLA.z, 2.6) && longe(x, z, 18.6, 16.2, 1.8) && longe(x, z, 24.2, 22.6, 2)) out.push({ x, z });
  return out;
})();

/** Bancos da praça (onde alguém tira um cochilo): de costas para o encosto, como no Bairro.ts. */
export const BANCOS_PRACA: { x: number; z: number; yaw: number }[] = (
  [
    [15.5, 12.6, 0],
    [21.5, 12.6, 0],
    [20.5, 25.8, Math.PI],
    [11.4, 17.5, Math.PI / 2],
    [23.2, 17.5, -Math.PI / 2],
  ] as const
).map(([x, z, yaw]) => ({ x: x + Math.sin(yaw) * 0.08, z: z + Math.cos(yaw) * 0.08, yaw }));

/** Cadeiras dos fregueses na área externa do bar. */
export const CADEIRAS_FREGUESES: { x: number; z: number; yaw: number }[] = [
  { x: 10.65, z: -9, yaw: Math.PI / 2 },
  { x: 16.35, z: -9, yaw: -Math.PI / 2 },
  { x: 23.4, z: -8.15, yaw: Math.PI },
  { x: 14.65, z: -9, yaw: Math.PI / 2 },
];

const NOMES_PASSANTES = ['Dona Fia', 'Seu Toinho', 'Neném', 'Cabeça', 'Dona Graça', 'Juninho', 'Galeguinha', 'Seu Zito', 'Dona Lia', 'Pitoco'];
const NOMES_FREGUESES = ['Seu Dedé', 'Dona Ritinha', 'Bigode', 'Toinho da Moto'];

const VEL = { passo: 1.25, pressa: 1.9 };
/** Quanto tempo cada tarefa fica no quadro antes de "se resolver sozinha" (ms). */
const VALIDADE = { servir: 150_000, confusao: 120_000, acordar: 160_000, entrega: 120_000, denuncia: 45_000 } as const;
const XP = { servir: 12, confusao: 16, acordar: 8, acordarJogador: 12, fiscalizar: 6, venda: 5, entrega: 10, prender: 20 };

export class Expediente {
  readonly npcs: Npc[] = [];
  readonly tarefas: Tarefa[] = [];
  readonly trab = new Map<string, Trabalhador>();
  private r: () => number;
  private nTarefa = 1;
  private timers = { confusao: 40, dormir: 70 };
  private compraT = new Map<string, number>();
  private fiscalPar = new Map<string, number>();
  agora = 0;

  constructor(
    private g: GanchosExpediente,
    seed = 1234,
  ) {
    this.r = mulberry32(seed);
    NOMES_FREGUESES.forEach((nome, i) => {
      const c = CADEIRAS_FREGUESES[i];
      this.npcs.push({ id: i, nome, seed: 900 + i * 37, tipo: 'fregues', x: c.x, z: c.z, yaw: c.yaw, estado: 'sentado', fala: '', falaAte: 0, alvo: null, t: 10 + this.r() * 30, quer: '', lugar: c, vendedor: '' });
    });
    NOMES_PASSANTES.forEach((nome, i) => {
      const p = CAMINHOS[Math.floor(this.r() * CAMINHOS.length)];
      this.npcs.push({ id: 10 + i, nome, seed: 300 + i * 53, tipo: 'passante', x: p.x, z: p.z, yaw: 0, estado: 'parado', fala: '', falaAte: 0, alvo: null, t: this.r() * 4, quer: '', lugar: null, vendedor: '' });
    });
  }

  // ───────────── trabalhadores ─────────────

  entrar(id: string, salvo?: { xp?: Partial<Record<EmpregoId, number>>; licencaAte?: number; detidoAte?: number }): Trabalhador {
    let t = this.trab.get(id);
    if (!t) {
      const xp = { garcom: 0, gcm: 0, ambulante: 0, aviaozinho: 0 };
      for (const e of IDS_EMPREGOS) xp[e] = Math.max(0, Math.floor(Number(salvo?.xp?.[e]) || 0));
      t = { emprego: null, xp, licencaAte: Number(salvo?.licencaAte) || 0, bandeja: null, mini: null, advertencias: 0, bloqueadoAte: 0, fiscalizadoEm: 0, ganho: 0, carga: 0, detidoAte: Number(salvo?.detidoAte) || 0, passagens: 0 };
      this.trab.set(id, t);
    }
    return t;
  }

  sair(id: string): void {
    this.largarServico(id);
    this.trab.delete(id);
    for (let i = this.tarefas.length - 1; i >= 0; i--) if (this.tarefas[i].jogador === id) this.tarefas.splice(i, 1);
  }

  /** O que salvar no perfil. */
  salvavel(id: string): { xp: Record<EmpregoId, number>; licencaAte: number; detidoAte: number } | null {
    const t = this.trab.get(id);
    return t ? { xp: { ...t.xp }, licencaAte: t.licencaAte, detidoAte: t.detidoAte } : null;
  }

  deServico(e: EmpregoId): string[] {
    return [...this.trab.entries()].filter(([, t]) => t.emprego === e).map(([id]) => id);
  }

  private largarServico(id: string): void {
    const t = this.trab.get(id);
    if (!t) return;
    t.emprego = null;
    t.mini = null;
    if (t.bandeja) {
      const tf = this.tarefas.find((x) => x.id === t.bandeja!.tarefa);
      if (tf) tf.pega = '';
      t.bandeja = null;
    }
    for (const n of this.npcs) if (n.vendedor === id) this.liberarNpc(n);
    // entregas do aviãozinho somem junto (e quem esperava vai embora)
    for (const tf of [...this.tarefas])
      if (tf.tipo === 'entrega' && tf.pega === id) {
        this.removerTarefa(tf);
        for (const i of tf.npcs) {
          const n = this.npcs[this.idx(i)];
          if (n) this.liberarNpc(n);
        }
      }
    for (const tf of this.tarefas) if (tf.pega === id) tf.pega = '';
  }

  /** Quem está detido no xadrez agora. */
  detidos(): string[] {
    return [...this.trab.entries()].filter(([, t]) => t.detidoAte > this.agora).map(([id]) => id);
  }

  resumo(): Resumo {
    const trabalhadores: Resumo['trabalhadores'] = {};
    for (const [id, t] of this.trab) trabalhadores[id] = { emprego: t.emprego, bandeja: t.bandeja?.item ?? '', licenca: t.licencaAte > this.agora };
    return { tarefas: this.tarefas, trabalhadores };
  }

  // ───────────── ações ─────────────

  acao(id: string, bruto: unknown, pessoas: PessoaCtx[]): void {
    const m = (bruto ?? {}) as Record<string, unknown>;
    const eu = pessoas.find((p) => p.id === id);
    const t = this.trab.get(id);
    if (!eu || !t || typeof m.acao !== 'string') return;
    const resp = (ok: boolean, msg: string) => this.g.responder(id, ok, msg);
    const agora = this.agora;
    switch (m.acao) {
      case 'ponto': {
        if (t.emprego) {
          const e = t.emprego;
          const ganho = t.ganho;
          this.largarServico(id);
          this.g.mudou(id);
          return resp(true, `Saiu do serviço de ${EMPREGOS[e].nome.toLowerCase()}. Hoje rendeu ${formatarDinheiro(ganho)}.`);
        }
        const e = IDS_EMPREGOS.find((x) => x === m.emprego);
        if (!e) return;
        const p = EMPREGOS[e].ponto;
        if (Math.hypot(eu.x - p.x, eu.z - p.z) > p.raio + 0.6) return resp(false, `Bata o ponto em: ${p.nome}.`);
        if (eu.apagado) return;
        if (t.detidoAte > agora) return resp(false, 'Detido no xadrez não bate ponto em lugar nenhum.');
        if (e === 'ambulante' && t.bloqueadoAte > agora) return resp(false, `Carrinho apreendido. Volta em ${Math.ceil((t.bloqueadoAte - agora) / 1000)} s.`);
        t.emprego = e;
        t.ganho = 0;
        t.advertencias = 0;
        this.g.mudou(id);
        if (e === 'aviaozinho') t.carga = 0;
        return resp(
          true,
          e === 'garcom'
            ? 'Ponto batido! Pedidos no balcão, entrega na mesa (T).'
            : e === 'gcm'
              ? 'Ponto batido! Fique de olho no rádio.'
              : e === 'ambulante'
                ? 'Carrinho na mão! Os fregueses vêm até você.'
                : 'Ninguém te viu aqui. Pegue a encomenda no orelhão (T) e não dê bandeira pra Guarda.',
        );
      }
      case 'licenca': {
        const p = EMPREGOS.gcm.ponto;
        if (Math.hypot(eu.x - p.x, eu.z - p.z) > p.raio + 0.6) return resp(false, 'A licença sai na Base da Guarda.');
        if (t.licencaAte > agora) return resp(false, 'Sua licença ainda vale.');
        if (!this.g.cobrar(id, PRECO_LICENCA, 'licença de ambulante')) return resp(false, `A licença custa ${formatarDinheiro(PRECO_LICENCA)}.`);
        t.licencaAte = agora + DURACAO_LICENCA;
        this.g.mudou(id);
        return resp(true, 'Licença de ambulante tirada: vale 2 horas. Carimbada e tudo!');
      }
      case 'pedir': {
        const item = PEDIDOS_GARCOM.find((x) => x === m.item);
        if (!item) return;
        if (!noBar(eu.x, eu.z)) return resp(false, 'Garçom só atende no bar e na área externa.');
        const garcons = this.deServico('garcom').filter((g) => g !== id);
        if (!garcons.length) return resp(false, 'Nenhum garçom de serviço agora. Peça no balcão (G).');
        if (this.tarefas.some((x) => x.jogador === id && x.tipo === 'servir')) return resp(false, 'Seu pedido já está a caminho.');
        const preco = LOJAS.bar.itens.find((i) => i.id === item)?.preco ?? 500;
        if (!this.g.cobrar(id, preco, `pedido ao garçom: ${item}`)) return resp(false, `Não tem ${formatarDinheiro(preco)}.`);
        this.novaTarefa({ tipo: 'servir', emprego: 'garcom', x: eu.x, z: eu.z, item, npcs: [], jogador: id, cliente: eu.nome });
        this.g.radio('garcom', `🍺 ${eu.nome} pediu ${DEF_CONSUMIVEIS[item].nome.toLowerCase()} na mesa.`);
        return resp(true, `Pedido feito (${formatarDinheiro(preco)}). O garçom já traz.`);
      }
      case 'comprar': {
        const p = produto(m.produto);
        const vend = typeof m.vendedor === 'string' ? m.vendedor : '';
        const tv = this.trab.get(vend);
        const pv = pessoas.find((x) => x.id === vend);
        if (!p || !tv || tv.emprego !== 'ambulante' || !pv || vend === id) return;
        if (Math.hypot(pv.x - eu.x, pv.z - eu.z) > ALCANCE_TRABALHO + 0.6) return resp(false, 'Chegue perto do carrinho.');
        if (!this.g.cobrar(id, p.preco, `carrinho: ${p.id}`)) return resp(false, `Custa ${formatarDinheiro(p.preco)}.`);
        this.g.darItem(id, p.id);
        const parte = Math.round(p.preco * MARGEM_AMBULANTE);
        this.ganhar(vend, 'ambulante', parte, XP.venda, `venda: ${p.id}`);
        this.g.responder(vend, true, `${eu.nome} comprou ${DEF_CONSUMIVEIS[p.id].nome.toLowerCase()}: +${formatarDinheiro(parte)}`);
        return resp(true, `${DEF_CONSUMIVEIS[p.id].nome} na bolsa!`);
      }
    }
    // daqui para baixo, só quem está de serviço
    const e = t.emprego;
    if (!e) return resp(false, 'Você não está de serviço.');
    switch (m.acao) {
      case 'encomenda': {
        if (e !== 'aviaozinho') return;
        const p = EMPREGOS.aviaozinho.ponto;
        if (Math.hypot(eu.x - p.x, eu.z - p.z) > p.raio + 0.6) return resp(false, 'A encomenda sai do orelhão do beco.');
        if (t.carga > 0) return resp(false, 'Entregue o que já está no bolso primeiro.');
        t.carga = CARGA_AVIAOZINHO;
        this.g.mudou(id);
        this.novaEntrega(id);
        return resp(true, `${CARGA_AVIAOZINHO} encomendas no bolso. O primeiro cliente já está esperando (📦 no mapa).`);
      }
      case 'abordar': {
        if (e !== 'gcm') return;
        const alvoId = typeof m.alvo === 'string' ? m.alvo : '';
        const ta = this.trab.get(alvoId);
        const pa = pessoas.find((p) => p.id === alvoId);
        if (!ta || !pa || alvoId === id) return;
        if (Math.hypot(pa.x - eu.x, pa.z - eu.z) > ALCANCE_TRABALHO + 0.6) return resp(false, 'Chegue mais perto para abordar.');
        if (ta.detidoAte > agora) return resp(false, `${pa.nome} já está no xadrez.`);
        const chave = `${id}>${alvoId}`;
        if (agora - (this.fiscalPar.get(chave) ?? -1e12) < 45_000) return resp(false, 'Você acabou de abordar essa pessoa.');
        this.fiscalPar.set(chave, agora);
        if (ta.emprego === 'aviaozinho' && ta.carga > 0) {
          // pego no flagra: perde a encomenda, paga multa e vai pro xadrez (sem violência, só a algema de brinquedo)
          const multa = this.g.cobrar(alvoId, MULTA_AVIAOZINHO, 'multa: encomenda suspeita') ? MULTA_AVIAOZINHO : 0;
          ta.carga = 0;
          ta.passagens++;
          this.largarServico(alvoId);
          ta.detidoAte = agora + TEMPO_XADREZ;
          this.g.detido?.(alvoId, true);
          this.g.mudou(alvoId);
          this.g.responder(alvoId, false, `Perdeu, aviãozinho! Encomenda apreendida${multa ? `, multa de ${formatarDinheiro(multa)}` : ''} e ${TEMPO_XADREZ / 1000} s no xadrez.`);
          const valor = Math.round(EMPREGOS.gcm.base * 2 * bonusNivel(t.xp.gcm));
          this.ganhar(id, 'gcm', valor, XP.prender, `deteve ${pa.nome}`);
          this.g.radio('gcm', `📻 ${eu.nome} deteve ${pa.nome} com encomenda suspeita. Bom trabalho, equipe!`);
          for (const tf of [...this.tarefas]) if (tf.tipo === 'denuncia') this.removerTarefa(tf);
          return resp(true, `Flagrante! Encomenda apreendida e ${pa.nome} no xadrez. +${formatarDinheiro(valor)}`);
        }
        this.g.responder(alvoId, true, ta.emprego === 'aviaozinho' ? `${eu.nome} te abordou… mas o bolso estava vazio. Ufa!` : `${eu.nome}, da Guarda, te abordou: tudo certo, cidadão.`);
        return resp(true, ta.emprego === 'aviaozinho' ? `${pa.nome} está limpo… por enquanto.` : `${pa.nome} está limpo. Desculpe o incômodo, cidadão!`);
      }
      case 'pegar': {
        if (e !== 'garcom') return;
        if (lojaPerto(eu.x, eu.z) !== 'bar') return resp(false, 'Os pedidos saem do balcão do bar.');
        if (t.bandeja || t.mini) return resp(false, 'Uma bandeja de cada vez!');
        const tf = this.tarefas.filter((x) => x.tipo === 'servir' && !x.pega).sort((a, b) => a.criada - b.criada)[0];
        if (!tf) return resp(false, 'Nenhum pedido esperando.');
        tf.pega = id;
        t.mini = { tipo: 'copo', tarefa: tf.id, inicio: agora, seq: [] };
        this.g.mudou(id);
        return resp(true, `Tirando ${DEF_CONSUMIVEIS[tf.item as Consumivel].nome.toLowerCase()} para ${tf.cliente}…`);
      }
      case 'acalmar': {
        if (e !== 'gcm' || t.mini) return;
        const tf = this.tarefaPerto(eu, 'confusao', 2.6);
        if (!tf) return resp(false, 'Nenhuma confusão aqui perto.');
        t.mini = { tipo: 'acalmar', tarefa: tf.id, inicio: agora, seq: sequenciaAcalmar(this.r, 5) };
        this.g.mudou(id);
        return resp(true, 'Bora conversar: repita o "respira fundo"!');
      }
      case 'mini': {
        const mi = t.mini;
        if (!mi) return;
        const tf = this.tarefas.find((x) => x.id === mi.tarefa);
        t.mini = null;
        this.g.mudou(id);
        if (!tf) return resp(false, 'Tarde demais: já resolveram.');
        if (agora - mi.inicio < MINIJOGO_MIN_MS[mi.tipo]) {
          if (mi.tipo === 'copo') tf.pega = '';
          return resp(false, 'Calma, sem pressa!');
        }
        const q = Math.max(0, Math.min(1, Number(m.qualidade) || 0));
        if (mi.tipo === 'copo') {
          t.bandeja = { tarefa: tf.id, item: tf.item as PedidoGarcom, qualidade: q };
          this.g.mudou(id);
          return resp(true, q > 0.8 ? 'Colarinho perfeito! Agora leva na mesa.' : q > 0.4 ? 'Tá bom! Leva na mesa.' : 'Meio torto… leva assim mesmo.');
        }
        // acalmou a confusão
        const valor = pagamentoAcalmar(t.xp.gcm, q);
        this.removerTarefa(tf);
        for (const n of tf.npcs.map((i) => this.npcs[this.idx(i)]).filter(Boolean)) {
          this.dizer(n, fala(this.r, 'calmo'));
          this.liberarNpc(n);
        }
        this.ganhar(id, 'gcm', valor, XP.confusao, 'acalmou uma confusão');
        return resp(true, `Confusão resolvida no papo! +${formatarDinheiro(valor)}`);
      }
      case 'entregar': {
        if (e === 'aviaozinho') return this.entregarEncomenda(id, eu, t);
        if (e !== 'garcom' || !t.bandeja) return;
        const tf = this.tarefas.find((x) => x.id === t.bandeja!.tarefa);
        if (!tf) {
          t.bandeja = null;
          this.g.mudou(id);
          return resp(false, 'O cliente desistiu… a bebida volta pro balcão.');
        }
        const alvo = tf.jogador ? pessoas.find((p) => p.id === tf.jogador) : this.npcs[this.idx(tf.npcs[0])];
        if (!alvo) {
          this.removerTarefa(tf);
          t.bandeja = null;
          return;
        }
        if (Math.hypot(alvo.x - eu.x, alvo.z - eu.z) > ALCANCE_TRABALHO) return resp(false, `Leve até ${tf.cliente}.`);
        const seg = (agora - tf.criada) / 1000;
        const { salario, gorjeta } = pagamentoServir(t.xp.garcom, t.bandeja.qualidade, seg, !!tf.jogador);
        if (tf.jogador) this.g.darItem(tf.jogador, tf.item as Consumivel);
        else this.dizer(this.npcs[this.idx(tf.npcs[0])], fala(this.r, 'obrigado'));
        if (tf.jogador) this.g.responder(tf.jogador, true, `${eu.nome} trouxe ${DEF_CONSUMIVEIS[tf.item as Consumivel].nome.toLowerCase()}!`);
        this.removerTarefa(tf);
        t.bandeja = null;
        this.ganhar(id, 'garcom', salario + gorjeta, XP.servir, `entrega para ${tf.cliente}`);
        return resp(true, `Entregue! +${formatarDinheiro(salario)}${gorjeta ? ` e ${formatarDinheiro(gorjeta)} de gorjeta` : ''}.`);
      }
      case 'acordar': {
        if (e !== 'gcm') return;
        const tf = this.tarefaPerto(eu, 'acordar', ALCANCE_TRABALHO + 0.4, pessoas);
        if (!tf) return resp(false, 'Ninguém dormindo aqui perto.');
        this.removerTarefa(tf);
        let valor: number;
        if (tf.jogador) {
          this.g.acordar(tf.jogador);
          valor = Math.round(EMPREGOS.gcm.base * 0.8 * bonusNivel(t.xp.gcm));
          this.g.responder(tf.jogador, true, `${eu.nome}, da Guarda do Bairro, te acordou. Água e cama!`);
          this.ganhar(id, 'gcm', valor, XP.acordarJogador, `acordou ${tf.cliente}`);
        } else {
          const n = this.npcs[this.idx(tf.npcs[0])];
          if (n) {
            this.dizer(n, fala(this.r, 'acordou'));
            this.liberarNpc(n);
          }
          valor = Math.round(EMPREGOS.gcm.base * 0.5 * bonusNivel(t.xp.gcm));
          this.ganhar(id, 'gcm', valor, XP.acordar, `acordou ${tf.cliente}`);
        }
        return resp(true, `${tf.cliente} acordou e foi pra casa. +${formatarDinheiro(valor)}`);
      }
      case 'fiscalizar': {
        if (e !== 'gcm') return;
        const alvoId = typeof m.alvo === 'string' ? m.alvo : '';
        const ta = this.trab.get(alvoId);
        const pa = pessoas.find((p) => p.id === alvoId);
        if (!ta || ta.emprego !== 'ambulante' || !pa) return resp(false, 'Ninguém com carrinho aqui.');
        if (Math.hypot(pa.x - eu.x, pa.z - eu.z) > ALCANCE_TRABALHO + 0.6) return resp(false, 'Chegue perto do carrinho.');
        const chave = `${id}>${alvoId}`;
        if (agora - (this.fiscalPar.get(chave) ?? -1e12) < 60_000) return resp(false, 'Você acabou de conferir esse carrinho.');
        this.fiscalPar.set(chave, agora);
        if (ta.licencaAte > agora) {
          this.ganhar(id, 'gcm', 0, 2, '');
          this.g.responder(alvoId, true, `${eu.nome} conferiu sua licença: tudo certo!`);
          return resp(true, `Licença de ${pa.nome} em dia.`);
        }
        ta.advertencias++;
        const valor = Math.round(EMPREGOS.gcm.base * 0.5 * bonusNivel(t.xp.gcm));
        this.ganhar(id, 'gcm', valor, XP.fiscalizar, `fiscalizou ${pa.nome}`);
        if (ta.advertencias >= 2) {
          const multa = this.g.cobrar(alvoId, MULTA_SEM_LICENCA, 'multa: carrinho sem licença') ? MULTA_SEM_LICENCA : 0;
          this.largarServico(alvoId);
          ta.bloqueadoAte = agora + 3 * 60_000;
          this.g.mudou(alvoId);
          this.g.responder(alvoId, false, `Segunda advertência: carrinho recolhido por 3 min${multa ? ` e multa de ${formatarDinheiro(multa)}` : ''}. Tire a licença na Base da Guarda!`);
          return resp(true, `Carrinho de ${pa.nome} recolhido. +${formatarDinheiro(valor)}`);
        }
        this.g.responder(alvoId, false, `Advertência de ${eu.nome}: carrinho sem licença! Mais uma e o carrinho vai pro depósito.`);
        return resp(true, `Advertência dada a ${pa.nome}. +${formatarDinheiro(valor)}`);
      }
      case 'vender': {
        if (e !== 'ambulante') return;
        const n = this.npcs[this.idx(Number(m.npc))];
        const p = produto(m.produto);
        if (!n || !p || n.estado !== 'comprando' || n.vendedor !== id) return resp(false, 'Esse freguês não é seu.');
        if (Math.hypot(n.x - eu.x, n.z - eu.z) > ALCANCE_TRABALHO + 0.6) return resp(false, 'Chegue perto do freguês.');
        if (p.id !== n.quer) {
          this.dizer(n, `Não, moço! Eu pedi ${DEF_CONSUMIVEIS[n.quer as Consumivel].nome.toLowerCase()}!`);
          return resp(false, `${n.nome} queria ${DEF_CONSUMIVEIS[n.quer as Consumivel].nome.toLowerCase()}.`);
        }
        const licenca = t.licencaAte > agora;
        const valor = Math.round(p.preco * MARGEM_AMBULANTE * bonusNivel(t.xp.ambulante) * (licenca ? 1.2 : 1));
        this.dizer(n, fala(this.r, 'obrigado'));
        this.liberarNpc(n);
        this.ganhar(id, 'ambulante', valor, XP.venda, `venda para ${n.nome}`);
        return resp(true, `Vendido! +${formatarDinheiro(valor)}`);
      }
    }
  }

  /** Um passante vai esperar a encomenda num canto da praça ou da calçada. */
  private novaEntrega(dono: string): void {
    const livres = this.passantesLivres();
    if (!livres.length) return;
    const n = livres[Math.floor(this.r() * livres.length)];
    const c = CAMINHOS[Math.floor(this.r() * CAMINHOS.length)];
    n.estado = 'indoEsperar';
    n.alvo = { x: c.x, z: c.z };
    n.vendedor = dono;
    n.t = 4;
    this.novaTarefa({ tipo: 'entrega', emprego: 'aviaozinho', x: c.x, z: c.z, item: '', npcs: [n.id], jogador: '', cliente: n.nome });
    const tf = this.tarefas[this.tarefas.length - 1];
    tf.pega = dono;
  }

  private entregarEncomenda(id: string, eu: PessoaCtx, t: Trabalhador): void {
    const resp = (ok: boolean, msg: string) => this.g.responder(id, ok, msg);
    if (t.carga <= 0) return resp(false, 'Bolso vazio. Pegue a encomenda no orelhão do beco.');
    const tf = this.tarefas.find((x) => x.tipo === 'entrega' && x.pega === id);
    const n = tf && this.npcs[this.idx(tf.npcs[0])];
    if (!tf || !n) return resp(false, 'Ninguém esperando agora.');
    if (Math.hypot(n.x - eu.x, n.z - eu.z) > ALCANCE_TRABALHO + 0.4) return resp(false, `Leve até ${tf.cliente} (📦).`);
    this.removerTarefa(tf);
    this.dizer(n, 'Valeu… e você não me viu, hein!');
    this.liberarNpc(n);
    t.carga--;
    const valor = Math.round(EMPREGOS.aviaozinho.base * bonusNivel(t.xp.aviaozinho));
    this.ganhar(id, 'aviaozinho', valor, XP.entrega, 'entrega');
    // o bairro é pequeno: alguém sempre vê
    if (this.r() < CHANCE_DENUNCIA && this.deServico('gcm').length) {
      this.novaTarefa({ tipo: 'denuncia', emprego: 'gcm', x: eu.x, z: eu.z, item: '', npcs: [], jogador: '', cliente: 'Denúncia anônima' });
      this.g.radio('gcm', `📻 Denúncia anônima: movimento estranho ${onde(eu.x, eu.z)}. Aborde quem estiver de bobeira por lá (T).`);
    }
    if (t.carga > 0) this.novaEntrega(id);
    this.g.mudou(id);
    resp(true, `Entregue. +${formatarDinheiro(valor)}${t.carga ? ` · faltam ${t.carga}` : ' · bolso vazio, volte ao orelhão'}`);
  }

  private ganhar(id: string, e: EmpregoId, valor: number, xp: number, motivo: string): void {
    const t = this.trab.get(id);
    if (!t) return;
    t.xp[e] += xp;
    t.ganho += valor;
    if (valor > 0) this.g.pagar(id, valor, `${EMPREGOS[e].nome}: ${motivo}`);
    this.g.mudou(id);
  }

  private idx(npcId: number): number {
    return this.npcs.findIndex((n) => n.id === npcId);
  }

  private tarefaPerto(eu: PessoaCtx, tipo: TipoTarefa, raio: number, pessoas: PessoaCtx[] = []): Tarefa | undefined {
    let melhor: Tarefa | undefined;
    let md = raio;
    for (const tf of this.tarefas) {
      if (tf.tipo !== tipo) continue;
      // confusão: vale o ponto do bate-boca (um dos dois pode ainda estar chegando)
      const p = tf.jogador ? pessoas.find((x) => x.id === tf.jogador) : tipo === 'confusao' ? undefined : this.npcs[this.idx(tf.npcs[0])];
      const x = p?.x ?? tf.x;
      const z = p?.z ?? tf.z;
      const d = Math.hypot(x - eu.x, z - eu.z);
      if (d < md) {
        md = d;
        melhor = tf;
      }
    }
    return melhor;
  }

  private novaTarefa(t: Omit<Tarefa, 'id' | 'criada' | 'pega'>): Tarefa {
    const tf: Tarefa = { ...t, id: this.nTarefa++, criada: this.agora, pega: '' };
    this.tarefas.push(tf);
    return tf;
  }

  private removerTarefa(tf: Tarefa): void {
    const i = this.tarefas.indexOf(tf);
    if (i >= 0) this.tarefas.splice(i, 1);
    for (const t of this.trab.values()) {
      if (t.bandeja?.tarefa === tf.id) t.bandeja = null;
      if (t.mini?.tarefa === tf.id) t.mini = null;
    }
  }

  private dizer(n: Npc | undefined, texto: string, seg = 4): void {
    if (!n) return;
    n.fala = texto;
    n.falaAte = this.agora + seg * 1000;
  }

  /** Volta à vida normal: freguês senta, passante sai andando. */
  private liberarNpc(n: Npc): void {
    n.vendedor = '';
    n.quer = '';
    if (n.tipo === 'fregues') {
      n.estado = 'sentado';
      n.t = 45 + this.r() * 50;
      return;
    }
    n.estado = 'parado';
    n.lugar = null;
    n.t = 1 + this.r() * 2;
  }

  // ───────────── simulação ─────────────

  /** Avança `dt` segundos. `agora` em ms (relógio de quem roda). */
  tique(dt: number, agora: number, pessoas: PessoaCtx[]): void {
    this.agora = agora;
    const garcons = this.deServico('garcom').length;
    const guardas = this.deServico('gcm').length;
    const ambulantes = this.deServico('ambulante');

    // tarefas vencidas se resolvem sozinhas
    for (const tf of [...this.tarefas]) {
      if (agora - tf.criada < VALIDADE[tf.tipo]) continue;
      this.removerTarefa(tf);
      const ns = tf.npcs.map((i) => this.npcs[this.idx(i)]).filter(Boolean);
      if (tf.tipo === 'servir') {
        if (tf.jogador) {
          const preco = LOJAS.bar.itens.find((i) => i.id === tf.item)?.preco ?? 0;
          this.g.pagar(tf.jogador, preco, 'pedido não entregue: estorno');
          this.g.responder(tf.jogador, false, 'O garçom não trouxe a tempo: dinheiro devolvido.');
        }
        for (const n of ns) {
          this.dizer(n, 'Desisto, vou no balcão…');
          this.liberarNpc(n);
        }
      } else for (const n of ns) this.liberarNpc(n);
    }

    // aviãozinho com encomenda e sem cliente (o anterior cansou de esperar): chama outro
    for (const id of this.deServico('aviaozinho')) {
      const t = this.trab.get(id)!;
      if (t.carga > 0 && !this.tarefas.some((x) => x.tipo === 'entrega' && x.pega === id)) this.novaEntrega(id);
    }

    // fim do xadrez
    for (const [id, t] of this.trab)
      if (t.detidoAte && t.detidoAte <= agora) {
        t.detidoAte = 0;
        this.g.detido?.(id, false);
        this.g.mudou(id);
        this.g.responder(id, true, 'Liberado do xadrez. Juízo, hein!');
      }

    // jogador apagado vira chamado da guarda
    if (guardas)
      for (const p of pessoas)
        if (p.apagado && !this.tarefas.some((x) => x.jogador === p.id && x.tipo === 'acordar')) {
          this.novaTarefa({ tipo: 'acordar', emprego: 'gcm', x: p.x, z: p.z, item: '', npcs: [], jogador: p.id, cliente: p.nome });
          this.g.radio('gcm', `📻 QAP! ${p.nome} apagou perto de ${onde(p.x, p.z)}. Alguém vai lá?`);
        }
    for (const tf of [...this.tarefas]) if (tf.tipo === 'acordar' && tf.jogador && !pessoas.some((p) => p.id === tf.jogador && p.apagado)) this.removerTarefa(tf);

    // confusão e cochilo (só com guarda de serviço, para não lotar o quadro)
    if (guardas) {
      this.timers.confusao -= dt;
      this.timers.dormir -= dt;
      if (this.timers.confusao <= 0 && !this.tarefas.some((x) => x.tipo === 'confusao')) {
        this.timers.confusao = 50 + this.r() * 60;
        this.comecarConfusao();
      }
      if (this.timers.dormir <= 0 && this.tarefas.filter((x) => x.tipo === 'acordar' && !x.jogador).length < 1) {
        this.timers.dormir = 70 + this.r() * 70;
        this.comecarCochilo();
      }
    }

    // fregueses do ambulante
    for (const v of ambulantes) {
      const pv = pessoas.find((p) => p.id === v);
      if (!pv) continue;
      const lic = (this.trab.get(v)?.licencaAte ?? 0) > agora;
      const t = (this.compraT.get(v) ?? 6) - dt;
      if (t > 0) {
        this.compraT.set(v, t);
        continue;
      }
      this.compraT.set(v, lic ? 9 + this.r() * 9 : 16 + this.r() * 14);
      if (this.npcs.filter((n) => n.vendedor === v).length >= 2) continue;
      const livres = this.npcs.filter((n) => n.tipo === 'passante' && (n.estado === 'andando' || n.estado === 'parado') && Math.hypot(n.x - pv.x, n.z - pv.z) < 30);
      const n = livres.sort((a, b) => Math.hypot(a.x - pv.x, a.z - pv.z) - Math.hypot(b.x - pv.x, b.z - pv.z))[0];
      if (!n) continue;
      n.estado = 'indoComprar';
      n.vendedor = v;
      n.quer = PRODUTOS[Math.floor(this.r() * PRODUTOS.length)].id;
      n.t = 45;
    }

    // cada NPC
    for (const n of this.npcs) {
      if (n.fala && agora > n.falaAte) n.fala = '';
      n.t -= dt;
      switch (n.estado) {
        case 'sentado':
          if (n.lugar) Object.assign(n, { x: n.lugar.x, z: n.lugar.z, yaw: n.lugar.yaw });
          if (n.tipo === 'fregues' && garcons && n.t <= 0 && !this.tarefas.some((x) => x.npcs.includes(n.id))) {
            const item = PEDIDOS_GARCOM[Math.floor(this.r() * 3)];
            this.novaTarefa({ tipo: 'servir', emprego: 'garcom', x: n.x, z: n.z, item, npcs: [n.id], jogador: '', cliente: n.nome });
            this.dizer(n, fala(this.r, 'pedido', { item: COM_ARTIGO[item]! }), 6);
            this.g.radio('garcom', `🍺 ${n.nome} pediu ${DEF_CONSUMIVEIS[item].nome.toLowerCase()}.`);
          } else if (n.tipo === 'fregues' && n.t <= -40 && this.tarefas.some((x) => x.npcs.includes(n.id))) {
            n.t = 0;
            this.dizer(n, fala(this.r, 'demora'));
          }
          break;
        case 'parado':
          if (n.t <= 0) {
            const perto = CAMINHOS.filter((c) => Math.hypot(c.x - n.x, c.z - n.z) < 13 && Math.hypot(c.x - n.x, c.z - n.z) > 2);
            const c = perto[Math.floor(this.r() * perto.length)] ?? CAMINHOS[Math.floor(this.r() * CAMINHOS.length)];
            n.alvo = { x: c.x + (this.r() - 0.5), z: c.z + (this.r() - 0.5) };
            n.estado = 'andando';
          }
          break;
        case 'andando':
          if (this.andar(n, VEL.passo, dt)) {
            n.estado = 'parado';
            n.t = 1 + this.r() * 5;
          }
          break;
        case 'indoBrigar':
          if (this.andar(n, VEL.pressa, dt)) {
            n.estado = 'discutindo';
            const tf = this.tarefas.find((x) => x.npcs.includes(n.id));
            const outro = tf && this.npcs[this.idx(tf.npcs.find((i) => i !== n.id)!)];
            if (outro) n.yaw = Math.atan2(outro.x - n.x, outro.z - n.z);
          }
          break;
        case 'discutindo':
          if (n.t <= 0) {
            n.t = 2.5 + this.r() * 2;
            this.dizer(n, fala(this.r, 'confusao'), 2.4);
          }
          break;
        case 'indoDormir':
          if (this.andar(n, VEL.passo, dt)) {
            n.estado = 'dormindo';
            if (n.lugar) n.yaw = n.lugar.yaw;
          }
          break;
        case 'dormindo':
          if (n.t <= 0) {
            n.t = 6;
            this.dizer(n, fala(this.r, 'dormindo'), 3);
          }
          break;
        case 'indoEsperar':
          if (this.andar(n, VEL.passo, dt)) {
            n.estado = 'esperando';
            n.t = 3;
          }
          break;
        case 'esperando':
          if (!this.tarefas.some((x) => x.tipo === 'entrega' && x.npcs.includes(n.id))) this.liberarNpc(n);
          else if (n.t <= 0) {
            n.t = 9 + this.r() * 6;
            this.dizer(n, fala(this.r, 'esperando'), 3.5);
          }
          break;
        case 'indoComprar':
        case 'comprando': {
          const pv = pessoas.find((p) => p.id === n.vendedor);
          if (!pv || this.trab.get(n.vendedor)?.emprego !== 'ambulante' || n.t <= 0) {
            if (n.t <= 0) this.dizer(n, 'Desisto, demorou demais…');
            this.liberarNpc(n);
            break;
          }
          const d = Math.hypot(pv.x - n.x, pv.z - n.z);
          if (d > 1.5) {
            if (n.estado === 'comprando' && d < 3) break; // espera um pouco
            n.estado = 'indoComprar';
            n.alvo = { x: pv.x + ((n.x - pv.x) / d) * 1.1, z: pv.z + ((n.z - pv.z) / d) * 1.1 };
            this.andar(n, VEL.pressa, dt);
          } else if (n.estado === 'indoComprar') {
            n.estado = 'comprando';
            n.yaw = Math.atan2(pv.x - n.x, pv.z - n.z);
            this.dizer(n, fala(this.r, 'compra', { produto: COM_ARTIGO[n.quer as Consumivel]! }), 8);
          }
          break;
        }
      }
    }
  }

  /** Anda em direção ao alvo; true quando chegou. */
  private andar(n: Npc, vel: number, dt: number): boolean {
    if (!n.alvo) return true;
    const dx = n.alvo.x - n.x;
    const dz = n.alvo.z - n.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.12) {
      n.x = n.alvo.x;
      n.z = n.alvo.z;
      n.alvo = null;
      return true;
    }
    const passo = Math.min(d, vel * dt);
    n.x += (dx / d) * passo;
    n.z += (dz / d) * passo;
    n.yaw = Math.atan2(dx, dz);
    return false;
  }

  private passantesLivres(): Npc[] {
    return this.npcs.filter((n) => n.tipo === 'passante' && (n.estado === 'andando' || n.estado === 'parado'));
  }

  private comecarConfusao(): void {
    const livres = this.passantesLivres();
    if (livres.length < 2) return;
    const a = livres[Math.floor(this.r() * livres.length)];
    const b = livres.filter((n) => n !== a).sort((x, y) => Math.hypot(x.x - a.x, x.z - a.z) - Math.hypot(y.x - a.x, y.z - a.z))[0];
    const pracas = CAMINHOS.filter((c) => c.z > PRACA.z0);
    const c = pracas[Math.floor(this.r() * pracas.length)];
    for (const [n, s] of [
      [a, -1],
      [b, 1],
    ] as const) {
      n.estado = 'indoBrigar';
      n.alvo = { x: c.x + s * 0.55, z: c.z };
      n.t = 0;
    }
    this.novaTarefa({ tipo: 'confusao', emprego: 'gcm', x: c.x, z: c.z, item: '', npcs: [a.id, b.id], jogador: '', cliente: `${a.nome} e ${b.nome}` });
    this.g.radio('gcm', `📻 QAP! ${a.nome} e ${b.nome} batendo boca em ${onde(c.x, c.z)}. Vai lá acalmar!`);
  }

  private comecarCochilo(): void {
    const livres = this.passantesLivres();
    const ocupados = new Set(this.npcs.filter((n) => n.estado === 'dormindo' || n.estado === 'indoDormir').map((n) => `${n.lugar?.x},${n.lugar?.z}`));
    const banco = BANCOS_PRACA.find((b) => !ocupados.has(`${b.x},${b.z}`));
    if (!livres.length || !banco) return;
    const n = livres.sort((a, b) => Math.hypot(a.x - banco.x, a.z - banco.z) - Math.hypot(b.x - banco.x, b.z - banco.z))[0];
    n.estado = 'indoDormir';
    n.lugar = banco;
    n.alvo = { x: banco.x, z: banco.z };
    n.t = 3;
    this.novaTarefa({ tipo: 'acordar', emprego: 'gcm', x: banco.x, z: banco.z, item: '', npcs: [n.id], jogador: '', cliente: n.nome });
    this.g.radio('gcm', `📻 ${n.nome} pegou no sono num banco da praça. Dá uma acordada nele.`);
  }
}

/** "na praça", "na calçada do bar"… para o rádio. */
export function onde(x: number, z: number): string {
  if (x >= PRACA.x0 && x <= PRACA.x1 && z >= PRACA.z0 && z <= PRACA.z1) return 'na praça';
  if (noBar(x, z)) return 'no bar';
  if (z > 0) return 'na calçada do lado da praça';
  return 'na calçada do bar';
}

/** Para o cliente desenhar: o NPC visto de fora. */
export interface NpcVisao {
  id: number;
  nome: string;
  seed: number;
  x: number;
  z: number;
  yaw: number;
  estado: EstadoNpc;
  fala: string;
  quer: string;
  vendedor: string;
}
