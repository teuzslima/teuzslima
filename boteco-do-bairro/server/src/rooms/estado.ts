import { schema, t } from '@colyseus/schema';

/** Estado sincronizado da sala. O cliente decodifica por reflexão (não precisa desta classe). */
export const Jogador = schema(
  {
    nome: t.string().default('Visitante'),
    /** JSON validado de Aparencia (shared/aparencia.ts). */
    aparencia: t.string().default('{}'),
    x: t.float32().default(0),
    y: t.float32().default(0),
    z: t.float32().default(0),
    yaw: t.float32().default(0),
    andar: t.float32().default(0),
    correr: t.float32().default(0),
    noAr: t.boolean().default(false),
    emote: t.string().default('nenhum'),
    fumando: t.string().default(''),
    fumar: t.float32().default(0),
    tosse: t.float32().default(0),
    enrolar: t.float32().default(0),
    seda: t.uint8().default(0),
    caido: t.boolean().default(false),
    rag: t.array('float32'),
    /** Incrementa a cada movimento recebido (o cliente usa para montar o buffer de interpolação). */
    seq: t.uint32().default(0),
    // M3: o que tem na mão, embriaguez (autoridade do servidor) e quem carrega quem
    mao: t.string().default(''),
    beber: t.float32().default(0),
    teor: t.float32().default(0),
    ressaca: t.float32().default(0),
    apagado: t.boolean().default(false),
    carregadoPor: t.string().default(''),
    carregando: t.string().default(''),
    // M5: emprego de serviço ('' = folga), o que leva na bandeja e se o carrinho tem licença
    emprego: t.string().default(''),
    bandeja: t.string().default(''),
    licenca: t.boolean().default(false),
    /** No xadrez da Guarda (aviãozinho pego no flagra). */
    detido: t.boolean().default(false),
  },
  'Jogador',
);
export type Jogador = InstanceType<typeof Jogador>;

export const PropEstado = schema(
  {
    x: t.float32().default(0),
    y: t.float32().default(0),
    z: t.float32().default(0),
    qx: t.float32().default(0),
    qy: t.float32().default(0),
    qz: t.float32().default(0),
    qw: t.float32().default(1),
    /** sessionId de quem está simulando agora ('' = ninguém, prop dormindo). */
    dono: t.string().default(''),
    quebrado: t.boolean().default(false),
    seq: t.uint32().default(0),
  },
  'PropEstado',
);
export type PropEstado = InstanceType<typeof PropEstado>;

/** Mesa de sinuca (M4). A partida vai em JSON (bolas, vez, grupos...). */
export const MesaSinuca = schema(
  {
    /** 'livre' | 'desafio' | 'jogando' */
    estado: t.string().default('livre'),
    a: t.string().default(''),
    b: t.string().default(''),
    nomeA: t.string().default(''),
    nomeB: t.string().default(''),
    /** Aposta de cada um (centavos). */
    aposta: t.uint32().default(0),
    partida: t.string().default(''),
    /** Conta as tacadas (o cliente anima quando muda). */
    seq: t.uint32().default(0),
    /** Até quando (relógio do servidor, ms) as bolas estão rolando. */
    ocupadaAte: t.float64().default(0),
  },
  'MesaSinuca',
);
export type MesaSinuca = InstanceType<typeof MesaSinuca>;

/** Mesa de truco/dominó/damas. `info` = InfoMesaJogo e `pub` = visão pública do jogo (JSON). */
export const MesaJogoEstado = schema(
  {
    tipo: t.string().default(''),
    info: t.string().default(''),
    pub: t.string().default(''),
    seq: t.uint32().default(0),
  },
  'MesaJogoEstado',
);
export type MesaJogoEstado = InstanceType<typeof MesaJogoEstado>;

/** NPC do bairro (M5): a simulação roda no servidor; o cliente interpola. */
export const NpcEstado = schema(
  {
    nome: t.string().default(''),
    seed: t.uint32().default(0),
    tipo: t.string().default('passante'),
    x: t.float32().default(0),
    z: t.float32().default(0),
    yaw: t.float32().default(0),
    estado: t.string().default('parado'),
    fala: t.string().default(''),
    quer: t.string().default(''),
    vendedor: t.string().default(''),
  },
  'NpcEstado',
);
export type NpcEstado = InstanceType<typeof NpcEstado>;

export const EstadoBairro = schema(
  {
    jogadores: t.map(Jogador),
    /** Só os props que já se mexeram desde que a sala abriu. */
    props: t.map(PropEstado),
    /** Minuto do dia (0–1440). */
    relogio: t.float32().default(19 * 60 + 40),
    sala: t.string().default(''),
    /** Conta da mesa do bar (centavos), para rachar. */
    conta: t.uint32().default(0),
    // M4
    mesas: t.map(MesaSinuca),
    tvCanal: t.string().default('esporte'),
    /** Jukebox em JSON: { tocando: {musica, inicio, nome} | null, fila: Pedido[] }. */
    juke: t.string().default('{"tocando":null,"fila":[]}'),
    // jogos de mesa
    jogos: t.map(MesaJogoEstado),
    // M5
    npcs: t.map(NpcEstado),
    /** Quadro de tarefas (JSON de Tarefa[]). */
    tarefas: t.string().default('[]'),
  },
  'EstadoBairro',
);
export type EstadoBairro = InstanceType<typeof EstadoBairro>;
