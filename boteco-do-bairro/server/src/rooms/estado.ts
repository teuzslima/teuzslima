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
  },
  'EstadoBairro',
);
export type EstadoBairro = InstanceType<typeof EstadoBairro>;
