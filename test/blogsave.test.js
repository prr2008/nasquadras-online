import test from 'node:test';
import assert from 'node:assert/strict';
import { saveConflict } from '../src/blog.js';

test('salvar artigo: só passa quem abriu a versão atual', () => {
  const cur = { id: 1, updated_at: 1000 };
  assert.equal(saveConflict(cur, 1000), null);
  assert.equal(saveConflict(null, undefined), null); // não existe: a rota responde 404
  assert.match(saveConflict(cur, 900), /recarregue/);
  assert.match(saveConflict(cur, undefined), /recarregue/); // editor antigo não manda a versão
});
