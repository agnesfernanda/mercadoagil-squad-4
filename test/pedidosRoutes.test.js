import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import express from 'express';
import rotas from '../src/routes/index.js';

async function iniciarServidor(t) {
  const app = express();
  app.use(express.json());
  app.use(rotas);
  const servidor = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => servidor.close(resolve)));
  await once(servidor, 'listening');
  return `http://127.0.0.1:${servidor.address().port}/pedidos`;
}

test('POST /pedidos retorna 501 com erro JSON enquanto a persistência está pendente', async (t) => {
  const url = await iniciarServidor(t);
  const resposta = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ itens: [{ produtoId: 1, quantidade: 2 }] }),
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(resposta.status, 501);
  assert.match(resposta.headers.get('content-type'), /^application\/json\b/);
  assert.deepEqual(await resposta.json(), {
    erros: ['Criação de pedidos ainda não implementada'],
  });
});

test('GET /pedidos sem corpo retorna 501 com erro JSON', async (t) => {
  const url = await iniciarServidor(t);
  const resposta = await fetch(url, { signal: AbortSignal.timeout(5000) });
  assert.equal(resposta.status, 501);
  assert.match(resposta.headers.get('content-type'), /^application\/json\b/);
  assert.deepEqual(await resposta.json(), {
    erros: ['Listagem de pedidos ainda não implementada.'],
  });
});
