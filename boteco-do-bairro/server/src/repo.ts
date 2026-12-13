import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { novaEmbriaguez, novoPerfil, validarBolsa, validarEmbriaguez, type Bolsa, type Embriaguez } from '@boteco/shared';

/** Um jogador salvo. A identidade é um token anônimo do navegador; aqui só fica o hash dele. */
export interface RegJogador {
  id: string;
  nome: string;
  aparencia: string;
  carteira: number;
  bolsa: Bolsa;
  embriaguez: Embriaguez;
  criadoEm: number;
  ultimoLogin: number;
  /** M5: XP por emprego e validade da licença de ambulante. */
  empregos: Empregos;
}

export interface Empregos {
  xp: Partial<Record<string, number>>;
  licencaAte: number;
  /** Sair do jogo não tira ninguém do xadrez. */
  detidoAte?: number;
}
export function validarEmpregos(x: unknown): Empregos {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const xp: Record<string, number> = {};
  if (o.xp && typeof o.xp === 'object')
    for (const [k, v] of Object.entries(o.xp as Record<string, unknown>)) if (['garcom', 'gcm', 'ambulante', 'aviaozinho'].includes(k)) xp[k] = Math.max(0, Math.floor(Number(v) || 0));
  return { xp, licencaAte: Math.max(0, Number(o.licencaAte) || 0), detidoAte: Math.max(0, Number(o.detidoAte) || 0) };
}
const lerJson = (s: unknown): unknown => {
  try {
    return JSON.parse(String(s ?? ''));
  } catch {
    return null;
  }
};

export interface Transacao {
  id: number;
  de: string | null;
  para: string | null;
  valor: number;
  motivo: string;
  criadoEm: number;
}

/**
 * Persistência atrás de uma interface pequena: hoje SQLite (embutido no Node 22+) ou um
 * arquivo JSON quando o SQLite não existe; amanhã Postgres sem mexer no jogo.
 */
export interface Repo {
  readonly tipo: string;
  porToken(token: string): RegJogador | null;
  criar(token: string, nome: string, aparencia: string): RegJogador;
  salvar(j: RegJogador): void;
  transacao(de: string | null, para: string | null, valor: number, motivo: string): void;
  extrato(id: string, limite?: number): Transacao[];
  fechar(): void;
}

export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');
export const tokenValido = (t: unknown): t is string => typeof t === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(t);

function novoRegistro(nome: string, aparencia: string): RegJogador {
  const p = novoPerfil();
  const agora = Date.now();
  return { id: randomUUID(), nome, aparencia, carteira: p.carteira, bolsa: p.bolsa, embriaguez: novaEmbriaguez(), criadoEm: agora, ultimoLogin: agora, empregos: { xp: {}, licencaAte: 0 } };
}

// ───────────── SQLite ─────────────

interface Stmt {
  run(...a: unknown[]): unknown;
  get(...a: unknown[]): unknown;
  all(...a: unknown[]): unknown[];
}
interface Db {
  exec(sql: string): void;
  prepare(sql: string): Stmt;
  close(): void;
}

class SqliteRepo implements Repo {
  readonly tipo = 'sqlite';
  private q: Record<string, Stmt>;
  constructor(private db: Db) {
    db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY, token_hash TEXT UNIQUE NOT NULL, nome TEXT NOT NULL, aparencia TEXT NOT NULL,
        carteira_centavos INTEGER NOT NULL, bolsa TEXT NOT NULL, embriaguez TEXT NOT NULL,
        criado_em INTEGER NOT NULL, ultimo_login INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS transacoes (
        id INTEGER PRIMARY KEY AUTOINCREMENT, de_id TEXT, para_id TEXT, valor_centavos INTEGER NOT NULL,
        motivo TEXT NOT NULL, criado_em INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS transacoes_de ON transacoes(de_id);
      CREATE INDEX IF NOT EXISTS transacoes_para ON transacoes(para_id);`);
    // M5: coluna nova em bancos antigos
    const cols = (db.prepare('PRAGMA table_info(players)').all() as { name: string }[]).map((c) => c.name);
    if (!cols.includes('empregos')) db.exec(`ALTER TABLE players ADD COLUMN empregos TEXT NOT NULL DEFAULT '{}'`);
    this.q = {
      porToken: db.prepare('SELECT * FROM players WHERE token_hash = ?'),
      criar: db.prepare(
        'INSERT INTO players (id, token_hash, nome, aparencia, carteira_centavos, bolsa, embriaguez, criado_em, ultimo_login) VALUES (?,?,?,?,?,?,?,?,?)',
      ),
      salvar: db.prepare('UPDATE players SET nome=?, aparencia=?, carteira_centavos=?, bolsa=?, embriaguez=?, ultimo_login=?, empregos=? WHERE id=?'),
      transacao: db.prepare('INSERT INTO transacoes (de_id, para_id, valor_centavos, motivo, criado_em) VALUES (?,?,?,?,?)'),
      extrato: db.prepare('SELECT * FROM transacoes WHERE de_id = ? OR para_id = ? ORDER BY id DESC LIMIT ?'),
    };
  }
  porToken(token: string): RegJogador | null {
    const r = this.q.porToken.get(hashToken(token)) as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      id: String(r.id),
      nome: String(r.nome),
      aparencia: String(r.aparencia),
      carteira: Number(r.carteira_centavos),
      bolsa: validarBolsa(JSON.parse(String(r.bolsa))),
      embriaguez: validarEmbriaguez(JSON.parse(String(r.embriaguez))),
      criadoEm: Number(r.criado_em),
      ultimoLogin: Number(r.ultimo_login),
      empregos: validarEmpregos(lerJson(r.empregos)),
    };
  }
  criar(token: string, nome: string, aparencia: string): RegJogador {
    const j = novoRegistro(nome, aparencia);
    this.q.criar.run(j.id, hashToken(token), j.nome, j.aparencia, j.carteira, JSON.stringify(j.bolsa), JSON.stringify(j.embriaguez), j.criadoEm, j.ultimoLogin);
    return j;
  }
  salvar(j: RegJogador): void {
    this.q.salvar.run(j.nome, j.aparencia, Math.round(j.carteira), JSON.stringify(j.bolsa), JSON.stringify(j.embriaguez), j.ultimoLogin, JSON.stringify(j.empregos), j.id);
  }
  transacao(de: string | null, para: string | null, valor: number, motivo: string): void {
    this.q.transacao.run(de, para, Math.round(valor), motivo.slice(0, 80), Date.now());
  }
  extrato(id: string, limite = 20): Transacao[] {
    return (this.q.extrato.all(id, id, limite) as Record<string, unknown>[]).map((r) => ({
      id: Number(r.id),
      de: (r.de_id as string | null) ?? null,
      para: (r.para_id as string | null) ?? null,
      valor: Number(r.valor_centavos),
      motivo: String(r.motivo),
      criadoEm: Number(r.criado_em),
    }));
  }
  fechar(): void {
    this.db.close();
  }
}

// ───────────── JSON (fallback e testes) ─────────────

interface ArquivoJson {
  players: (RegJogador & { tokenHash: string })[];
  transacoes: Transacao[];
}

/** Guarda tudo num arquivo JSON (ou só na memória, sem arquivo). Para Node sem SQLite e para testes. */
export class JsonRepo implements Repo {
  readonly tipo: string;
  private dados: ArquivoJson = { players: [], transacoes: [] };
  private timer: ReturnType<typeof setTimeout> | null = null;
  constructor(private arquivo: string | null) {
    this.tipo = arquivo ? 'json' : 'memoria';
    if (arquivo && existsSync(arquivo)) {
      try {
        this.dados = JSON.parse(readFileSync(arquivo, 'utf8')) as ArquivoJson;
      } catch {
        console.warn('[boteco] arquivo de dados corrompido; começando do zero');
      }
    }
  }
  private gravar(): void {
    if (!this.arquivo || this.timer) return;
    this.timer = setTimeout(() => this.gravarAgora(), 500);
  }
  private gravarAgora(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (!this.arquivo) return;
    const tmp = this.arquivo + '.tmp';
    writeFileSync(tmp, JSON.stringify(this.dados));
    renameSync(tmp, this.arquivo);
  }
  porToken(token: string): RegJogador | null {
    const h = hashToken(token);
    const r = this.dados.players.find((p) => p.tokenHash === h);
    if (!r) return null;
    const { tokenHash: _, ...j } = r;
    return { ...j, bolsa: validarBolsa(j.bolsa), embriaguez: validarEmbriaguez(j.embriaguez), empregos: validarEmpregos(j.empregos) };
  }
  criar(token: string, nome: string, aparencia: string): RegJogador {
    const j = novoRegistro(nome, aparencia);
    this.dados.players.push({ ...structuredClone(j), tokenHash: hashToken(token) });
    this.gravar();
    return j;
  }
  salvar(j: RegJogador): void {
    const i = this.dados.players.findIndex((p) => p.id === j.id);
    if (i < 0) return;
    this.dados.players[i] = { ...structuredClone(j), tokenHash: this.dados.players[i].tokenHash };
    this.gravar();
  }
  transacao(de: string | null, para: string | null, valor: number, motivo: string): void {
    const id = (this.dados.transacoes.at(-1)?.id ?? 0) + 1;
    this.dados.transacoes.push({ id, de, para, valor: Math.round(valor), motivo: motivo.slice(0, 80), criadoEm: Date.now() });
    if (this.dados.transacoes.length > 20000) this.dados.transacoes.splice(0, 5000);
    this.gravar();
  }
  extrato(id: string, limite = 20): Transacao[] {
    return this.dados.transacoes.filter((t) => t.de === id || t.para === id).slice(-limite).reverse();
  }
  fechar(): void {
    this.gravarAgora();
  }
}

/**
 * Abre o banco: `BOTECO_DB=:memoria:` (testes), senão SQLite em `server/dados/boteco.sqlite`;
 * se o Node não tiver SQLite, cai para `server/dados/boteco.json`.
 */
export async function abrirRepo(caminho = process.env.BOTECO_DB ?? fileURLToPath(new URL('../dados/boteco.sqlite', import.meta.url))): Promise<Repo> {
  if (caminho === ':memoria:') return new JsonRepo(null);
  mkdirSync(dirname(caminho), { recursive: true });
  try {
    // silencia o aviso de "experimental" só para este import
    const emitir = process.emitWarning;
    process.emitWarning = (() => {}) as typeof process.emitWarning;
    const { DatabaseSync } = await import('node:sqlite').finally(() => (process.emitWarning = emitir));
    return new SqliteRepo(new DatabaseSync(caminho) as unknown as Db);
  } catch {
    return new JsonRepo(caminho.replace(/\.sqlite$/, '') + '.json');
  }
}
