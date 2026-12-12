import {
  ALTERNANCIAS_ENROLAR,
  LIMITE_RASGAR,
  TEMPO_ENROLAR,
  ZONA_ESPALHAR,
  ZONA_FECHAR,
  gastarParaEnrolar,
  notaEnrolar,
  notaEspalhar,
  notaFechar,
  resultadoEnrolar,
  type Bolsa,
  type ResultadoEnrolar,
} from '@boteco/shared';
import type { Input } from '../core/Input';
import { tocar } from '../audio/Sfx';

type Etapa = 'espalhar' | 'enrolar' | 'fechar' | 'resultado';

/**
 * Minijogo de enrolar tabaco na seda, em 3 etapas:
 * 1) segurar para espalhar o tabaco (soltar na faixa verde; demais, rasga),
 * 2) alternar esquerda/direita para enrolar,
 * 3) apertar na hora certa para fechar a seda.
 */
export class Enrolar {
  ativo = false;
  /** Desistiu antes de mexer no tabaco: o material voltou para a bolsa. */
  devolveu = false;
  private etapa: Etapa = 'espalhar';
  private bolsa: Bolsa | null = null;
  private nivel = 0;
  private comecou = false;
  private alternancias = 0;
  private ultimoLado: 'E' | 'D' | null = null;
  private tempoEtapa = 0;
  private notas: [number, number, number] = [0, 0, 0];
  private resultado: ResultadoEnrolar | null = null;
  private el: HTMLDivElement;
  private titulo: HTMLDivElement;
  private instrucao: HTMLDivElement;
  private barra: HTMLDivElement;
  private zona: HTMLDivElement;
  private marcador: HTMLDivElement;
  private enchimento: HTMLDivElement;
  private passos: HTMLSpanElement[];

  constructor(container: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'enrolar escondido';
    this.el.innerHTML = `
      <div class="enrolar-cartao">
        <div class="enrolar-passos"><span>1 · Espalhar</span><span>2 · Enrolar</span><span>3 · Fechar</span></div>
        <div class="enrolar-titulo"></div>
        <div class="enrolar-barra"><div class="enrolar-zona"></div><div class="enrolar-enchimento"></div><div class="enrolar-marcador"></div></div>
        <div class="enrolar-instrucao"></div>
        <small>F / B para desistir</small>
      </div>`;
    container.appendChild(this.el);
    this.titulo = this.el.querySelector('.enrolar-titulo')!;
    this.instrucao = this.el.querySelector('.enrolar-instrucao')!;
    this.barra = this.el.querySelector('.enrolar-barra')!;
    this.zona = this.el.querySelector('.enrolar-zona')!;
    this.marcador = this.el.querySelector('.enrolar-marcador')!;
    this.enchimento = this.el.querySelector('.enrolar-enchimento')!;
    this.passos = [...this.el.querySelectorAll<HTMLSpanElement>('.enrolar-passos span')];
  }

  /** Começa a enrolar; gasta 1 tabaco e 1 seda. Retorna uma mensagem se não deu. */
  iniciar(bolsa: Bolsa): string | null {
    if (bolsa.tabaco <= 0) return 'Acabou o tabaco. Tem no mercadinho (G no balcão).';
    if (bolsa.sedas <= 0) return 'Acabou a seda. Tem no mercadinho (G no balcão).';
    gastarParaEnrolar(bolsa);
    this.devolveu = false;
    this.bolsa = bolsa;
    this.ativo = true;
    this.nivel = 0;
    this.comecou = false;
    this.alternancias = 0;
    this.ultimoLado = null;
    this.notas = [0, 0, 0];
    this.resultado = null;
    this.irPara('espalhar');
    this.el.classList.remove('escondido');
    return null;
  }

  private irPara(e: Etapa): void {
    this.etapa = e;
    this.tempoEtapa = 0;
    const i = ['espalhar', 'enrolar', 'fechar'].indexOf(e);
    this.passos.forEach((p, k) => p.classList.toggle('atual', k === i));
    this.barra.classList.toggle('escondido', e === 'resultado');
    if (e === 'espalhar') {
      this.titulo.textContent = 'Espalhe o tabaco na seda';
      this.instrucao.innerHTML = 'Segure <kbd>ESPAÇO</kbd> / <kbd>A</kbd> e solte na faixa verde. Demais, rasga!';
      this.mostrarZona(ZONA_ESPALHAR);
    } else if (e === 'enrolar') {
      this.titulo.textContent = 'Enrole!';
      this.instrucao.innerHTML = 'Alterne <kbd>A</kbd> <kbd>D</kbd> (ou <kbd>←</kbd> <kbd>→</kbd> / <kbd>LB</kbd> <kbd>RB</kbd>) rapidinho';
      this.zona.style.display = 'none';
    } else if (e === 'fechar') {
      this.titulo.textContent = 'Lamba e feche a seda';
      this.instrucao.innerHTML = 'Aperte <kbd>ESPAÇO</kbd> / <kbd>A</kbd> com o marcador no verde';
      this.mostrarZona(ZONA_FECHAR);
    }
  }

  private mostrarZona([a, b]: [number, number]): void {
    this.zona.style.display = 'block';
    this.zona.style.left = `${a * 100}%`;
    this.zona.style.width = `${(b - a) * 100}%`;
  }

  /** Avança o minijogo. Retorna o resultado quando termina (uma vez). */
  update(dt: number, input: Input): ResultadoEnrolar | null {
    if (!this.ativo || !this.bolsa) return null;
    this.tempoEtapa += dt;
    const apertou = input.consumir('pular');

    if (this.etapa !== 'resultado' && input.consumir('cair')) {
      // Desistiu: só devolve o material se ainda não tinha mexido no tabaco
      this.devolveu = this.etapa === 'espalhar' && !this.comecou;
      if (this.devolveu) {
        this.bolsa.tabaco++;
        this.bolsa.sedas++;
      }
      this.fechar();
      return { qualidade: null, frase: 'Desistiu de enrolar.' };
    }

    switch (this.etapa) {
      case 'espalhar': {
        if (input.segurandoPrincipal) {
          this.comecou = true;
          this.nivel += dt * 0.42;
          if (Math.random() < dt * 6) tocar('enrolando', 0.4);
        } else if (this.comecou) {
          this.notas[0] = notaEspalhar(this.nivel);
          tocar(this.notas[0] > 0.8 ? 'acerto' : 'enrolando', 0.6);
          this.irPara('enrolar');
          break;
        }
        if (this.nivel >= LIMITE_RASGAR) {
          this.notas[0] = 0;
          return this.terminar(true);
        }
        this.enchimento.style.width = `${Math.min(1, this.nivel) * 100}%`;
        this.marcador.style.left = `${Math.min(1, this.nivel) * 100}%`;
        break;
      }
      case 'enrolar': {
        const lado = input.apertouEsq ? 'E' : input.apertouDir ? 'D' : null;
        if (lado && lado !== this.ultimoLado) {
          this.alternancias++;
          this.ultimoLado = lado;
          tocar('enrolando', 0.5);
        }
        const p = Math.min(1, this.alternancias / ALTERNANCIAS_ENROLAR);
        this.enchimento.style.width = `${p * 100}%`;
        this.marcador.style.left = `${p * 100}%`;
        if (p >= 1 || this.tempoEtapa > TEMPO_ENROLAR * 1.5) {
          this.notas[1] = notaEnrolar(this.alternancias, this.tempoEtapa);
          this.irPara('fechar');
        }
        break;
      }
      case 'fechar': {
        const pos = (Math.sin(this.tempoEtapa * 2.8 - Math.PI / 2) + 1) / 2;
        this.marcador.style.left = `${pos * 100}%`;
        this.enchimento.style.width = '0%';
        if (apertou) {
          this.notas[2] = notaFechar(pos);
          return this.terminar();
        }
        if (this.tempoEtapa > 6) {
          this.notas[2] = 0.2;
          return this.terminar();
        }
        break;
      }
      case 'resultado':
        if (this.tempoEtapa > 2.2) this.fechar();
        break;
    }
    return null;
  }

  private terminar(rasgou = false): ResultadoEnrolar {
    const r = resultadoEnrolar(this.notas, Math.random, rasgou);
    this.resultado = r;
    if (r.qualidade && this.bolsa) this.bolsa.enrolados.push(r.qualidade);
    tocar(r.qualidade ? 'acerto' : 'erro', 0.8);
    this.irPara('resultado');
    this.titulo.textContent = r.qualidade ? `Enrolado ${r.qualidade.toUpperCase()}!` : 'Deu ruim!';
    this.instrucao.textContent = r.frase + (r.qualidade ? ' Aperte C para fumar.' : '');
    return r;
  }

  private fechar(): void {
    this.ativo = false;
    this.el.classList.add('escondido');
  }

  /** Mãos ocupadas enrolando (o resultado ainda aparece, mas o boneco já está livre). */
  /** O que aparece nas mãos: 0 nada, 1 seda aberta (com `nivelTabaco`), 2 já enrolado. */
  get seda(): number {
    if (!this.maosOcupadas) return 0;
    return this.etapa === 'espalhar' ? 1 : 2;
  }

  /** Quanto tabaco já foi espalhado na seda (0..1). */
  get nivelTabaco(): number {
    return this.etapa === 'espalhar' ? Math.min(1, this.nivel) : 1;
  }

  get maosOcupadas(): boolean {
    return this.ativo && this.etapa !== 'resultado';
  }

  get ultimo(): ResultadoEnrolar | null {
    return this.resultado;
  }
}
