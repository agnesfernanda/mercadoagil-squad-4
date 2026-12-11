import assert from 'node:assert/strict';
import { randomInt, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import process from 'node:process';
import { after, before, test } from 'node:test';
import { URL } from 'node:url';
import express from 'express';
import { sequelize } from '../../src/config/db.js';
import {
  Categoria,
  Cliente,
  Cupom,
  ItemPedido,
  Pedido,
  PedidoCupom,
  Produto,
  Usuario,
  Vendedor,
} from '../../src/models/sequelize/index.js';
import { erroGlobal } from '../../src/middlewares/erros.js';
import rotas from '../../src/routes/pedidos.routes.js';

before(async () => {
  assert.equal(process.env.DB_LOCAL, 'pglite');
  const url = new URL(process.env.DATABASE_URL);
  assert.ok(['postgres:', 'postgresql:'].includes(url.protocol));
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.port, '5544');
  assert.equal(url.pathname, '/postgres');
  assert.equal(url.search, '');
  assert.equal(sequelize.config.host, '127.0.0.1');
  assert.equal(Number(sequelize.config.port), 5544);
  assert.equal(sequelize.config.database, 'postgres');
  assert.equal(sequelize.options.replication, false);
  const [[servidor]] = await sequelize.query('SELECT version() AS versao');
  assert.match(servidor.versao, /\(PGlite [^)]+\)/);
});

after(() => sequelize.close());

async function preparar(t) {
  const registros = [];
  t.after(async () => {
    for (const pedido of registros.filter(
      (registro) => registro instanceof Pedido,
    )) {
      const where = { pedido_id: pedido.id };
      await PedidoCupom.destroy({ where });
      await ItemPedido.destroy({ where });
      await pedido.destroy();
    }
    for (const registro of registros.reverse()) {
      if (!(registro instanceof Pedido)) await registro.destroy();
    }
  });
  async function criar(model, dados) {
    const registro = await model.create(dados);
    registros.push(registro);
    return registro;
  }
  async function criarCliente() {
    const usuario = await criar(Usuario, {
      email: `${randomUUID()}@example.test`,
      senha: randomUUID(),
      papel: 'cliente',
    });
    return criar(Cliente, {
      usuario_id: usuario.id,
      nome: 'Cliente de teste',
      cpf: String(randomInt(10 ** 11)).padStart(11, '0'),
      uf: 'BA',
    });
  }
  const cliente = await criarCliente();
  const outroCliente = await criarCliente();
  const vendedor = await Vendedor.findOne();
  assert.ok(vendedor, 'É necessário um vendedor no PGlite local.');
  const categoria = await criar(Categoria, {
    nome: randomUUID(),
    aliquota: 12,
    comissao: 8,
  });
  const produto = await criar(Produto, {
    nome: randomUUID(),
    preco: 120,
    estoque: 5,
    ativo: true,
    categoria_id: categoria.id,
    vendedor_id: vendedor.id,
  });
  const cupom = await criar(Cupom, {
    codigo: randomUUID(),
    tipo: 'percentual',
    valor: 10,
    validade: '2099-12-31',
    cumulativo: true,
  });

  const app = express();
  app.use(express.json());
  // Apenas neste servidor de testes o contexto vem de registros controlados.
  app.use((req, _res, next) => {
    const titular = req.get('x-teste-outro-cliente') ? outroCliente : cliente;
    req.usuario = { id: titular.usuario_id, papel: 'cliente' };
    next();
  });
  app.use('/pedidos', rotas);
  app.use(erroGlobal);
  const servidor = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => servidor.close(resolve)));
  await once(servidor, 'listening');

  async function post(caminho, body, outro = false) {
    const resposta = await globalThis.fetch(
      `http://127.0.0.1:${servidor.address().port}/pedidos${caminho}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(outro && { 'x-teste-outro-cliente': 'sim' }),
        },
        body: JSON.stringify(body),
        signal: globalThis.AbortSignal.timeout(5000),
      },
    );
    const dados = await resposta.json();
    if (resposta.status === 201) {
      const pedido = await Pedido.findByPk(dados.id);
      registros.push(pedido);
    }
    return { status: resposta.status, dados };
  }

  return { cliente, produto, categoria, cupom, post, criar };
}

test('cria, confirma e cancela por HTTP com valores históricos e controle de propriedade', async (t) => {
  const { cliente, produto, categoria, cupom, post } = await preparar(t);
  const criado = await post('', {
    itens: [{ produtoId: produto.id, quantidade: 2 }],
    cupons: [cupom.codigo],
  });
  assert.equal(criado.status, 201);
  const { id, status, subtotal, descontos, frete, tributos, total } =
    criado.dados;
  assert.deepEqual(
    [status, subtotal, descontos, frete, tributos, total],
    ['aberto', 240, 24, 28, 28.8, 244],
  );
  const pedido = await Pedido.findByPk(id);
  assert.equal(pedido.cliente_id, cliente.id);
  assert.equal(Number(pedido.total), total);
  const [item] = await pedido.getItens();
  assert.equal(item.quantidade, 2);
  assert.equal(item.produto_id, produto.id);
  assert.equal(Number(item.preco_unitario), 120);
  assert.equal(Number(item.aliquota_aplicada), 12);
  assert.equal(Number(item.comissao_aplicada), 8);
  assert.deepEqual(
    (await pedido.getCupons()).map(({ id }) => id),
    [cupom.id],
  );
  assert.equal((await produto.reload()).estoque, 5);

  assert.equal((await post(`/${id}/confirmar`, undefined, true)).status, 403);
  assert.equal((await post(`/${id}/cancelar`, undefined, true)).status, 403);
  await produto.update({ preco: 250 });
  await categoria.update({ aliquota: 20, comissao: 30 });

  const confirmado = await post(`/${id}/confirmar`);
  assert.equal(confirmado.status, 200);
  assert.deepEqual(confirmado.dados, { ...criado.dados, status: 'confirmado' });
  assert.equal((await produto.reload()).estoque, 3);
  assert.equal((await post(`/${id}/confirmar`)).status, 409);

  const cancelado = await post(`/${id}/cancelar`);
  assert.deepEqual(cancelado, {
    status: 200,
    dados: { id, status: 'cancelado' },
  });
  assert.equal((await produto.reload()).estoque, 5);
  assert.equal((await post(`/${id}/cancelar`)).status, 409);
});

test('rejeita dados inválidos e recursos inexistentes ou indisponíveis', async (t) => {
  const { cliente, produto, cupom, post } = await preparar(t);
  const itens = [{ produtoId: produto.id, quantidade: 1 }];
  assert.equal((await post('', { itens: [] })).status, 400);
  assert.equal(
    (await post('', { itens: [{ ...itens[0], quantidade: 0 }] })).status,
    400,
  );
  assert.equal(
    (await post('', { itens: [{ ...itens[0], preco: 1 }] })).status,
    400,
  );
  assert.equal((await post('', { itens, clienteId: cliente.id })).status, 400);
  assert.equal((await post('', { itens: [...itens, ...itens] })).status, 400);
  assert.equal(
    (await post('', { itens: [{ ...itens[0], produtoId: 2147483647 }] }))
      .status,
    404,
  );
  assert.equal(
    (await post('', { itens: [{ ...itens[0], quantidade: 6 }] })).status,
    409,
  );
  assert.equal((await post('', { itens, cupons: [randomUUID()] })).status, 404);
  assert.equal(
    (await post('', { itens, cupons: [cupom.codigo, cupom.codigo] })).status,
    409,
  );
  assert.equal((await post('/invalido/confirmar')).status, 400);
  assert.equal((await post('/2147483647/cancelar')).status, 404);
  await produto.update({ ativo: false });
  assert.equal((await post('', { itens })).status, 409);
  assert.equal(await Pedido.count({ where: { cliente_id: cliente.id } }), 0);
});

test('uma falha ao gravar os itens desfaz a criação do pedido', async (t) => {
  const { cliente, produto, post } = await preparar(t);
  ItemPedido.addHook('afterBulkCreate', 'falhaCriacao', () => {
    throw new Error('Falha simulada após gravar os itens.');
  });
  t.after(() => ItemPedido.removeHook('afterBulkCreate', 'falhaCriacao'));

  const resposta = await post('', {
    itens: [{ produtoId: produto.id, quantidade: 1 }],
  });
  assert.deepEqual(resposta, {
    status: 500,
    dados: { erros: ['Erro interno do servidor'] },
  });
  assert.equal(await Pedido.count({ where: { cliente_id: cliente.id } }), 0);
  assert.equal(
    await ItemPedido.count({ where: { produto_id: produto.id } }),
    0,
  );
  assert.equal((await produto.reload()).estoque, 5);
});

test('aplica cupons em pedido aberto, limita o desconto e serializa aplicações repetidas', async (t) => {
  const { produto, cupom, post, criar } = await preparar(t);
  const {
    dados: { id },
  } = await post('', { itens: [{ produtoId: produto.id, quantidade: 1 }] });
  const caminho = `/${id}/cupons`;
  const dados = { codigo: cupom.codigo };
  assert.equal((await post(caminho, dados, true)).status, 403);
  assert.equal((await post(caminho, { codigo: ' ' })).status, 400);
  assert.equal((await post(caminho, { codigo: randomUUID() })).status, 404);

  const respostas = await Promise.all([
    post(caminho, dados),
    post(caminho, dados),
  ]);
  assert.deepEqual(respostas.map(({ status }) => status).sort(), [200, 409]);
  assert.equal(
    respostas.find(({ status }) => status === 200).dados.descontos,
    12,
  );

  const outroCupom = await criar(Cupom, {
    codigo: randomUUID(),
    tipo: 'fixo',
    valor: 100,
    validade: '2099-12-31',
    cumulativo: false,
  });
  const segundo = { codigo: outroCupom.codigo };
  assert.equal((await post(caminho, segundo)).status, 409);
  await outroCupom.update({ cumulativo: true, validade: '2000-01-01' });
  assert.equal((await post(caminho, segundo)).status, 409);
  await outroCupom.update({ validade: '2099-12-31', ativo: false });
  assert.equal((await post(caminho, segundo)).status, 409);
  await outroCupom.update({ ativo: true, valor_minimo: 121 });
  assert.equal((await post(caminho, segundo)).status, 409);
  await outroCupom.update({ valor_minimo: 0 });
  const aplicado = await post(caminho, segundo);
  assert.equal(aplicado.status, 200);
  assert.equal(aplicado.dados.descontos, 36);
  assert.equal(aplicado.dados.total, 110.5);

  const terceiro = await criar(Cupom, {
    codigo: randomUUID(),
    tipo: 'fixo',
    valor: 1,
    validade: '2099-12-31',
    cumulativo: true,
  });
  assert.equal((await post(caminho, { codigo: terceiro.codigo })).status, 409);
  const pedido = await Pedido.findByPk(id);
  assert.deepEqual(
    (await pedido.getCupons({ order: [['id', 'ASC']] })).map(({ id }) => id),
    [cupom.id, outroCupom.id],
  );
  assert.equal(Number(pedido.desconto), 36);
  assert.equal(Number(pedido.total), 110.5);
  assert.equal((await produto.reload()).estoque, 5);

  assert.equal((await post(`/${id}/confirmar`)).status, 200);
  assert.match(
    (await post(caminho, { codigo: terceiro.codigo })).dados.erros[0],
    /não está aberto/,
  );
  assert.equal((await post(`/${id}/cancelar`)).status, 200);
  assert.match(
    (await post(caminho, { codigo: terceiro.codigo })).dados.erros[0],
    /não está aberto/,
  );
});

test('uma falha após atualizar o total desfaz o vínculo com o cupom e restaura os valores', async (t) => {
  const { produto, cupom, post } = await preparar(t);
  const {
    dados: { id, total },
  } = await post('', { itens: [{ produtoId: produto.id, quantidade: 1 }] });
  Pedido.addHook('afterUpdate', 'falhaCupom', () => {
    throw new Error('Falha simulada após atualizar o pedido com cupom.');
  });
  t.after(() => Pedido.removeHook('afterUpdate', 'falhaCupom'));

  assert.equal(
    (await post(`/${id}/cupons`, { codigo: cupom.codigo })).status,
    500,
  );
  const pedido = await Pedido.findByPk(id);
  assert.equal(await pedido.countCupons(), 0);
  assert.equal(Number(pedido.desconto), 0);
  assert.equal(Number(pedido.total), total);
});
