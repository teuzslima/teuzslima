import * as THREE from 'three';
import {
  CANAIS,
  CANAL_PADRAO,
  JUKEBOX,
  MUSICAS,
  TV_BAR,
  canal,
  formatarDinheiro,
  musica,
  noAr,
  ordenarFila,
  podePedir,
  radio,
  votar,
  type Musica,
  type Pedido,
} from '@boteco/shared';
import type { Rede } from '../net/Rede';
import { JukeboxSom } from '../audio/JukeboxSom';
import { TvTela } from '../render/TvTela';
import { esc, type Painel } from '../ui/Painel';

interface EstadoJuke {
  tocando: { musica: string; inicio: number; nome: string } | null;
  fila: Pedido[];
}

const EU = '__eu__';
const GENERO: Record<Musica['genero'], string> = { forro: 'Forró', brega: 'Brega', axe: 'Axé', samba: 'Samba', piseiro: 'Piseiro', arrocha: 'Arrocha' };

/**
 * TV e jukebox do bar. Online o servidor guarda o canal e a fila; o tempo vem do relógio do servidor.
 * Sozinho, tudo roda aqui (e a jukebox é de graça: não tem para quem pagar).
 */
export class TvJukebox {
  rede: Rede | null = null;
  readonly som: JukeboxSom;
  readonly tv: TvTela | null;
  private canalLocal = CANAL_PADRAO;
  private jukeLocal: EstadoJuke = { tocando: null, fila: [] };
  private nLocal = 1;
  private cache = { json: '', e: { tocando: null, fila: [] } as EstadoJuke };
  carteiraAtual: () => number = () => 0;
  /** Resposta de ação offline (vai para o painel/toast). */
  aoResposta: (ok: boolean, msg: string) => void = () => {};

  constructor(
    tela: THREE.Mesh | null,
    yChao: number,
    private painel: Painel,
  ) {
    this.tv = tela ? new TvTela(tela) : null;
    this.som = new JukeboxSom(new THREE.Vector3(JUKEBOX.x, yChao + 1.2, JUKEBOX.z));
    const anterior = painel.aoAcao;
    painel.aoAcao = (a) => {
      if (painel.dono === 'juke' || painel.dono === 'tv') this.acao(a);
      else anterior(a);
    };
  }

  agora(): number {
    return this.rede?.pronto ? this.rede.agoraServidor() : Date.now();
  }

  get canalAtual(): string {
    return this.rede?.pronto ? this.rede.tvCanal : this.canalLocal;
  }

  private juke(): EstadoJuke {
    if (!this.rede?.pronto) return this.jukeLocal;
    const j = this.rede.juke;
    if (j !== this.cache.json) {
      try {
        this.cache = { json: j, e: JSON.parse(j) as EstadoJuke };
      } catch {
        this.cache = { json: j, e: { tocando: null, fila: [] } };
      }
    }
    return this.cache.e;
  }

  /** O que está tocando agora (pedido ou rádio do bar). */
  tocandoAgora(): { musica: Musica; inicio: number; nome: string } {
    const j = this.juke();
    if (j.tocando) {
      const m = musica(j.tocando.musica);
      if (m) return { musica: m, inicio: j.tocando.inicio, nome: j.tocando.nome };
    }
    const r = radio(this.agora());
    return { ...r, nome: '' };
  }

  pertoJuke(x: number, z: number): boolean {
    return Math.hypot(x - JUKEBOX.x, z - JUKEBOX.z) <= JUKEBOX.alcance;
  }

  pertoTv(x: number, z: number): boolean {
    return Math.hypot(x - TV_BAR.x, z - TV_BAR.z) <= TV_BAR.alcance;
  }

  abrirJuke(): void {
    this.painel.abrir('juke', this.htmlJuke());
  }

  abrirTv(): void {
    this.painel.abrir('tv', this.htmlTv());
  }

  private meuId(): string {
    return this.rede?.meuId ?? EU;
  }

  private htmlJuke(): string {
    const j = this.juke();
    const t = this.tocandoAgora();
    const eu = this.meuId();
    const restam = Math.max(0, Math.round(t.musica.dur - (this.agora() - t.inicio) / 1000));
    const pagar = !!this.rede;
    const lista = MUSICAS.map((m, k) => {
      const tecla = k < 9 ? String(k + 1) : k === 9 ? '0' : '';
      return `<button data-acao="pedir:${m.id}" ${tecla ? `data-tecla="${tecla}"` : ''}><kbd>${tecla || '·'}</kbd><span class="loja-ico">🎵</span><span class="loja-nome">${m.titulo}<small>${m.artista} · ${GENERO[m.genero]}</small></span><b>${pagar ? formatarDinheiro(JUKEBOX.precoPedir) : 'grátis'}</b></button>`;
    }).join('');
    const fila = j.fila.length
      ? ordenarFila(j.fila)
          .map((p) => {
            const m = musica(p.musica);
            const votei = p.votos.includes(eu);
            return `<li><span>${p.furou ? '⚡ ' : ''}<b>${m?.titulo ?? '?'}</b> <small>pedida por ${esc(p.nome)} · ${p.votos.length} voto${p.votos.length === 1 ? '' : 's'}</small></span>
              <span>${p.por !== eu ? `<button data-acao="votar:${p.n}" class="${votei ? 'ligado' : ''}">${votei ? '👍 votou' : '👍 votar'}</button>` : ''}${pagar && !p.furou ? `<button data-acao="furar:${p.n}">⚡ furar ${formatarDinheiro(JUKEBOX.precoFurar)}</button>` : ''}</span></li>`;
          })
          .join('')
      : `<li><small>${j.tocando ? 'Fila vazia. Peça a próxima!' : 'Fila vazia: tá tocando a rádio do bar.'}</small></li>`;
    return `<div class="loja-topo"><h2>🎶 Jukebox do Sêo Zé</h2><span class="loja-carteira">${formatarDinheiro(this.carteiraAtual())}</span></div>
      <div class="juke-tocando">▶ <b>${t.musica.titulo}</b> · ${t.musica.artista}${t.nome ? ` · pedida por ${esc(t.nome)}` : ' · rádio do bar'} <small>(${Math.floor(restam / 60)}:${String(restam % 60).padStart(2, '0')})</small></div>
      <div class="loja-msg"></div>
      <div class="loja-itens">${lista}</div>
      <h3 class="painel-sub">Fila</h3><ul class="juke-fila">${fila}</ul>
      <div class="loja-aviso">Músicas e artistas inventados. A mais votada toca primeiro; quem paga fura a fila.</div>`;
  }

  private htmlTv(): string {
    const atual = this.canalAtual;
    const ar = noAr(atual, this.agora());
    const botoes = CANAIS.map(
      (c, k) => `<button data-acao="canal:${c.id}" data-tecla="${k + 1}" class="${c.id === atual ? 'ligado' : ''}"><kbd>${k + 1}</kbd><span class="loja-ico">📺</span><span class="loja-nome">${c.nome}<small>${noAr(c.id, this.agora())?.midia.titulo ?? ''}</small></span><b>${c.id === atual ? 'no ar' : ''}</b></button>`,
    ).join('');
    return `<div class="loja-topo"><h2>📺 Controle da TV</h2></div><div class="loja-msg"></div>
      <p class="painel-txt">Passando agora: <b>${ar?.midia.titulo ?? '—'}</b> (${canal(atual)?.nome ?? ''})</p>
      <div class="loja-itens">${botoes}</div>
      <div class="loja-aviso">Programas, times e comerciais fictícios. Todo mundo no bar vê o mesmo trecho.</div>`;
  }

  private acao(a: string): void {
    const [tipo, arg] = a.split(':');
    if (tipo === 'canal') {
      if (this.rede?.pronto) this.rede.tv(arg);
      else this.canalLocal = arg;
      return;
    }
    if (this.rede?.pronto) {
      if (tipo === 'pedir') this.rede.jukebox('pedir', arg);
      else if (tipo === 'votar' || tipo === 'furar') this.rede.jukebox(tipo, Number(arg));
      return;
    }
    // sozinho: de graça, a música pedida entra na hora se a fila estiver vazia
    const j = this.jukeLocal;
    if (tipo === 'pedir') {
      const r = podePedir(j.fila, arg, EU, Infinity);
      if (r.ok) {
        const n = this.nLocal++;
        j.fila.push({ n, musica: arg, por: EU, nome: 'Você', votos: [], furou: 0, ordem: n });
        if (!j.tocando) this.proximaLocal();
      }
      this.aoResposta(r.ok, r.msg);
    } else if (tipo === 'votar') this.aoResposta(false, votar(j.fila, Number(arg), EU).msg);
  }

  private proximaLocal(): void {
    const j = this.jukeLocal;
    const [p] = ordenarFila(j.fila);
    j.tocando = p ? { musica: p.musica, inicio: Date.now() + 500, nome: p.nome } : null;
    if (p) j.fila = j.fila.filter((x) => x !== p);
  }

  update(dt: number, camera: THREE.Camera, tempo: number): void {
    const agora = this.agora();
    // offline: troca de música quando acaba
    if (!this.rede?.pronto && this.jukeLocal.tocando) {
      const m = musica(this.jukeLocal.tocando.musica);
      if (!m || agora > this.jukeLocal.tocando.inicio + m.dur * 1000 + 1500) this.proximaLocal();
    }
    const t = this.tocandoAgora();
    this.som.update(t.musica, t.inicio, agora, camera);
    this.tv?.update(dt, agora, this.canalAtual, camera.position.distanceTo(new THREE.Vector3(TV_BAR.x, 2.5, TV_BAR.z)), tempo);
    if (this.painel.dono === 'juke') this.painel.mostrar(this.htmlJuke());
    if (this.painel.dono === 'tv') this.painel.mostrar(this.htmlTv());
  }
}
