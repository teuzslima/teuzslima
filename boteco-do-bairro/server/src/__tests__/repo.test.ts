import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { CARTEIRA_INICIAL } from '@boteco/shared';
import { abrirRepo, hashToken, tokenValido } from '../repo';

const dir = mkdtempSync(join(tmpdir(), 'boteco-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('Repo', () => {
  it('SQLite cria, salva, reabre e guarda o extrato', async () => {
    const arq = join(dir, 'teste.sqlite');
    const r1 = await abrirRepo(arq);
    expect(r1.tipo).toBe('sqlite');
    const j = r1.criar('token-de-teste-1234567', 'Ana', '{}');
    expect(j.carteira).toBe(CARTEIRA_INICIAL);
    j.carteira -= 900;
    j.bolsa.itens.cerveja = 2;
    j.embriaguez.teor = 0.3;
    r1.salvar(j);
    r1.transacao(j.id, null, 900, 'cerveja');
    r1.transacao(null, j.id, 3000, 'mesada');
    r1.fechar();
    const r2 = await abrirRepo(arq);
    const k = r2.porToken('token-de-teste-1234567')!;
    expect(k.id).toBe(j.id);
    expect(k.carteira).toBe(CARTEIRA_INICIAL - 900);
    expect(k.bolsa.itens.cerveja).toBe(2);
    expect(k.embriaguez.teor).toBeCloseTo(0.3);
    expect(r2.extrato(j.id).map((t) => t.motivo)).toEqual(['mesada', 'cerveja']);
    expect(r2.porToken('outro-token-qualquer-123')).toBeNull();
    r2.fechar();
  });
  it('token: só guarda o hash e recusa formato estranho', () => {
    expect(hashToken('abc')).toHaveLength(64);
    expect(tokenValido('curto')).toBe(false);
    expect(tokenValido("x'; DROP TABLE players;--aaaaaaa")).toBe(false);
    expect(tokenValido('AbC_123-xyzXYZ0987654321')).toBe(true);
  });
});
