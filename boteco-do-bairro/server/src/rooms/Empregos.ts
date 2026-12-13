import { Expediente, MSG, XADREZ, acordarDaGuarda, type PessoaCtx } from '@boteco/shared';
import { NpcEstado } from './estado';
import type { CtxJogo } from './MesasJogo';

/** M5: liga o Expediente (shared) à sala: dinheiro no perfil, NPCs e tarefas no estado sincronizado. */
export class Empregos {
  readonly ex: Expediente;
  private tarefasJson = '[]';
  private ultimo = Date.now();

  constructor(
    private ctx: CtxJogo,
    hooks: { acordar(id: string): void; salvarEmpregos(id: string): void },
  ) {
    this.ex = new Expediente(
      {
        pagar: (id, valor, motivo) => {
          const r = ctx.reg(id);
          if (!r) return;
          r.carteira += valor;
          ctx.transacao(null, r.id, valor, motivo);
          ctx.carteiraMudou(id);
        },
        cobrar: (id, valor, motivo) => {
          const r = ctx.reg(id);
          if (!r || r.carteira < valor) return false;
          r.carteira -= valor;
          ctx.transacao(r.id, null, valor, motivo);
          ctx.carteiraMudou(id);
          return true;
        },
        darItem: (id, item) => {
          const r = ctx.reg(id);
          if (!r) return;
          r.bolsa.itens[item] = (r.bolsa.itens[item] ?? 0) + 1;
          ctx.carteiraMudou(id);
        },
        acordar: (id) => {
          const r = ctx.reg(id);
          if (r && acordarDaGuarda(r.embriaguez)) hooks.acordar(id);
        },
        responder: (id, ok, msg) => ctx.responder(id, ok, msg),
        radio: (emprego, texto) => {
          for (const id of this.ex.deServico(emprego)) ctx.enviar(id, MSG.radio, { emprego, texto });
        },
        detido: (id, preso) => {
          const j = ctx.state.jogadores.get(id);
          if (!j) return;
          j.detido = preso;
          if (preso) {
            j.carregando = '';
            j.carregadoPor = '';
          } else {
            j.x = XADREZ.saida.x;
            j.z = XADREZ.saida.z;
          }
          hooks.salvarEmpregos(id);
        },
        mudou: (id) => {
          hooks.salvarEmpregos(id);
          this.espelhar(id);
          this.enviarPerfil(id);
        },
      },
      (Date.now() & 0xffff) + 7,
    );
    for (const n of this.ex.npcs) {
      const e = new NpcEstado();
      e.nome = n.nome;
      e.seed = n.seed;
      e.tipo = n.tipo;
      ctx.state.npcs.set(String(n.id), e);
    }
    this.publicar();
  }

  entrou(id: string): void {
    const r = this.ctx.reg(id);
    const t = this.ex.entrar(id, r?.empregos);
    // saiu do jogo detido: volta pro xadrez
    const j = this.ctx.state.jogadores.get(id);
    if (j && t.detidoAte > Date.now()) j.detido = true;
    this.espelhar(id);
    this.enviarPerfil(id);
  }

  saiu(id: string): void {
    this.ex.sair(id);
    this.publicar();
  }

  aoTrabalho(id: string, msg: unknown): void {
    if ((msg as { acao?: unknown })?.acao === 'perfil') return this.enviarPerfil(id);
    this.ex.agora = Date.now();
    this.ex.acao(id, msg, this.pessoas());
    this.publicar();
  }

  tique(): void {
    const agora = Date.now();
    const dt = Math.min(1, (agora - this.ultimo) / 1000);
    this.ultimo = agora;
    this.ex.tique(dt, agora, this.pessoas());
    // detido fica na gaiola
    this.ctx.state.jogadores.forEach((j) => {
      if (!j.detido) return;
      if (Math.hypot(j.x - XADREZ.x, j.z - XADREZ.z) > 0.6) {
        j.x = XADREZ.x;
        j.z = XADREZ.z;
      }
    });
    this.publicar();
  }

  private pessoas(): PessoaCtx[] {
    const out: PessoaCtx[] = [];
    this.ctx.state.jogadores.forEach((j, id) => out.push({ id, nome: j.nome, x: j.x, z: j.z, apagado: j.apagado }));
    return out;
  }

  private espelhar(id: string): void {
    const j = this.ctx.state.jogadores.get(id);
    const t = this.ex.trab.get(id);
    if (!j || !t) return;
    // o aviãozinho anda à paisana: para os outros, está de folga
    j.emprego = t.emprego === 'aviaozinho' ? '' : (t.emprego ?? '');
    j.bandeja = t.bandeja?.item ?? '';
    j.licenca = t.licencaAte > Date.now();
  }

  enviarPerfil(id: string): void {
    const t = this.ex.trab.get(id);
    if (!t) return;
    this.ctx.enviar(id, MSG.trabPerfil, {
      emprego: t.emprego,
      xp: t.xp,
      licencaAte: t.licencaAte,
      bandeja: t.bandeja,
      mini: t.mini ? { tipo: t.mini.tipo, seq: t.mini.seq, tarefa: t.mini.tarefa } : null,
      ganho: t.ganho,
      carga: t.carga,
      detidoAte: t.detidoAte,
      passagens: t.passagens,
      advertencias: t.advertencias,
      bloqueadoAte: t.bloqueadoAte,
      agora: Date.now(),
    });
  }

  private publicar(): void {
    const st = this.ctx.state;
    for (const n of this.ex.npcs) {
      const e = st.npcs.get(String(n.id));
      if (!e) continue;
      const r = (v: number) => Math.round(v * 100) / 100;
      if (e.x !== r(n.x)) e.x = r(n.x);
      if (e.z !== r(n.z)) e.z = r(n.z);
      const yaw = Math.round(n.yaw * 50) / 50;
      if (e.yaw !== yaw) e.yaw = yaw;
      if (e.estado !== n.estado) e.estado = n.estado;
      if (e.fala !== n.fala) e.fala = n.fala;
      if (e.quer !== n.quer) e.quer = n.quer;
      if (e.vendedor !== n.vendedor) e.vendedor = n.vendedor;
    }
    const tj = JSON.stringify(this.ex.tarefas.map((t) => ({ id: t.id, tipo: t.tipo, emprego: t.emprego, x: Math.round(t.x * 10) / 10, z: Math.round(t.z * 10) / 10, item: t.item, npcs: t.npcs, jogador: t.jogador, cliente: t.cliente, pega: t.pega, criada: t.criada })));
    if (tj !== this.tarefasJson) {
      this.tarefasJson = tj;
      st.tarefas = tj;
    }
    // licença vence sozinha
    st.jogadores.forEach((j, id) => {
      const t = this.ex.trab.get(id);
      const lic = !!t && t.licencaAte > Date.now();
      if (j.licenca !== lic) j.licenca = lic;
    });
  }
}
