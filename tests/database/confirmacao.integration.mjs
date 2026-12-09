import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomInt, randomUUID } from 'node:crypto';
import process from 'node:process';
import { URL } from 'node:url';
import { UniqueConstraintError } from 'sequelize';

import { sequelize } from '../../src/config/db.js';
import {
  Cliente,
  Categoria,
  Vendedor,
  Produto,
  Pedido,
  ItemPedido,
  Cupom,
  PedidoCupom,
  Usuario,
} from '../../src/models/sequelize/index.js';
import {
  confirmarPedido,
  cancelarPedido,
} from '../../src/services/pedidoTransacaoService.js';
import {
  COMISSOES_POR_CATEGORIA,
  TRIBUTOS_POR_CATEGORIA,
} from '../../src/config/regras.js';

before(async () => {
  // Confere tanto a URL quanto o destino efetivo antes de qualquer gravação.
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

after(async () => {
  await sequelize.close();
});

async function preparar(t) {
  const registros = [];
  t.after(async () => {
    for (const registro of registros.reverse()) {
      await registro.destroy();
    }
  });

  async function criar(model, dados) {
    const registro = await model.create(dados);
    registros.push(registro);
    return registro;
  }

  const clientes = await Cliente.findAll({ limit: 2, order: [['id', 'ASC']] });
  assert.equal(
    clientes.length,
    2,
    'São necessários dois clientes dos seeders locais.',
  );
  const [cliente, outroCliente] = clientes;
  const vendedor = await Vendedor.findOne();
  const categoria = await Categoria.findOne({ where: { nome: 'Eletronicos' } });
  assert.ok(
    vendedor && categoria,
    'São necessários vendedor e categoria dos seeders locais.',
  );

  const pedido = await criar(Pedido, { cliente_id: cliente.id });
  const confirmar = () => confirmarPedido(pedido.id, cliente.id, 'Nordeste');
  const cancelar = () => cancelarPedido(pedido.id, cliente.id);

  async function criarProduto(dados = {}) {
    return criar(Produto, {
      nome: `Produto de teste ${randomUUID()}`,
      preco: 120,
      estoque: 10,
      ativo: true,
      vendedor_id: vendedor.id,
      categoria_id: categoria.id,
      ...dados,
    });
  }

  function criarItem(produto, dados = {}) {
    return criar(ItemPedido, {
      pedido_id: pedido.id,
      produto_id: produto.id,
      quantidade: 1,
      preco_unitario: '120.00',
      aliquota_aplicada: '12.00',
      comissao_aplicada: '8.00',
      ...dados,
    });
  }

  async function aplicarCupom(dados = {}) {
    const cupom = await criar(Cupom, {
      codigo: `TESTE-${randomUUID()}`,
      tipo: 'fixo',
      valor: 10,
      validade: '2099-12-31',
      cumulativo: true,
      ...dados,
    });
    await criar(PedidoCupom, { pedido_id: pedido.id, cupom_id: cupom.id });
    return cupom;
  }

  return {
    criar,
    pedido,
    cliente,
    outroCliente,
    confirmar,
    cancelar,
    criarProduto,
    criarItem,
    aplicarCupom,
  };
}

async function conferirEstoques(pares) {
  for (const [produto, estoque] of pares) {
    await produto.reload();
    assert.equal(produto.estoque, estoque);
  }
}

async function conferirPedido(pedido, status, valores = {}) {
  await pedido.reload();
  assert.equal(pedido.status, status);
  for (const [campo, valor] of Object.entries(valores)) {
    assert.equal(Number(pedido[campo]), valor, campo);
  }
}

test('confirma pedido e dá baixa no estoque', async (t) => {
  const { pedido, confirmar, criarProduto, criarItem } = await preparar(t);
  const produto = await criarProduto();
  await criarItem(produto);

  const resultado = await confirmar();

  await conferirPedido(pedido, 'confirmado', { total: 146.5 });
  await conferirEstoques([[produto, 9]]);
  assert.equal(resultado.tributos, 14.4);
  assert.equal(resultado.comissao, 9.6);
  assert.equal(resultado.repasses[0].repasse, 110.4);
});

test('estoque insuficiente em um produto impede qualquer baixa', async (t) => {
  const { pedido, confirmar, criarProduto, criarItem } = await preparar(t);
  const disponivel = await criarProduto();
  const insuficiente = await criarProduto({ estoque: 1 });
  await criarItem(disponivel, { quantidade: 2 });
  await criarItem(insuficiente, { quantidade: 2 });

  await assert.rejects(confirmar, {
    status: 409,
    message: /Estoque insuficiente/,
  });
  await conferirPedido(pedido, 'aberto', { total: 0 });
  await conferirEstoques([
    [disponivel, 10],
    [insuficiente, 1],
  ]);
});

test('produto inativo impede a confirmação mesmo com estoque', async (t) => {
  const { pedido, confirmar, criarProduto, criarItem } = await preparar(t);
  const produto = await criarProduto({ ativo: false });
  await criarItem(produto);

  await assert.rejects(confirmar, { status: 409, message: /indisponível/ });
  await conferirPedido(pedido, 'aberto');
  await conferirEstoques([[produto, 10]]);
});

function falharDepoisDeGravarPedido(t, pedido, status, estoques) {
  const nome = `falha-${randomUUID()}`;
  Pedido.addHook('afterUpdate', nome, async (registro, { transaction }) => {
    if (registro.id !== pedido.id || registro.status !== status) return;
    assert.ok(transaction);
    const gravado = await Pedido.findByPk(pedido.id, { transaction });
    assert.equal(gravado.status, status);
    for (const [produto, estoque] of estoques) {
      const gravado = await Produto.findByPk(produto.id, { transaction });
      assert.equal(gravado.estoque, estoque);
    }
    // Erro SQL real, após a baixa/devolução e a escrita do pedido.
    await sequelize.query('SELECT 1 / 0', { transaction });
  });
  t.after(() => Pedido.removeHook('afterUpdate', nome));
}

test('falha SQL após as gravações da confirmação desfaz pedido e baixas', async (t) => {
  const { pedido, confirmar, criarProduto, criarItem } = await preparar(t);
  const primeiro = await criarProduto();
  const segundo = await criarProduto();
  await criarItem(primeiro, { quantidade: 2 });
  await criarItem(segundo, { quantidade: 3 });
  falharDepoisDeGravarPedido(t, pedido, 'confirmado', [
    [primeiro, 8],
    [segundo, 7],
  ]);

  await assert.rejects(confirmar, (erro) => erro.original?.code === '22012');
  await conferirPedido(pedido, 'aberto', {
    subtotal: 0,
    desconto: 0,
    frete: 0,
    tributos: 0,
    total: 0,
  });
  await conferirEstoques([
    [primeiro, 10],
    [segundo, 10],
  ]);
});

test('falha SQL após as gravações do cancelamento desfaz a devolução', async (t) => {
  const { pedido, confirmar, cancelar, criarProduto, criarItem } =
    await preparar(t);
  const produto = await criarProduto();
  await criarItem(produto);
  await confirmar();
  falharDepoisDeGravarPedido(t, pedido, 'cancelado', [[produto, 10]]);

  await assert.rejects(cancelar, (erro) => erro.original?.code === '22012');
  await conferirPedido(pedido, 'confirmado', { total: 146.5 });
  await conferirEstoques([[produto, 9]]);
});

test('rejeita a confirmação de pedido vazio', async (t) => {
  const { pedido, confirmar } = await preparar(t);
  await assert.rejects(confirmar, { status: 409, message: /pedido vazio/ });
  await conferirPedido(pedido, 'aberto');
});

test('rejeita confirmação duplicada sem nova baixa', async (t) => {
  const { pedido, confirmar, criarProduto, criarItem } = await preparar(t);
  const produto = await criarProduto();
  await criarItem(produto);

  await confirmar();
  await assert.rejects(confirmar, { status: 409 });
  await conferirPedido(pedido, 'confirmado');
  await conferirEstoques([[produto, 9]]);
});

test('cancela pedido aberto sem devolver estoque', async (t) => {
  const { pedido, confirmar, cancelar, criarProduto, criarItem } =
    await preparar(t);
  const produto = await criarProduto();
  await criarItem(produto);

  assert.deepEqual(await cancelar(), { id: pedido.id, status: 'cancelado' });
  await assert.rejects(confirmar, { status: 409 });
  await conferirPedido(pedido, 'cancelado', { total: 0 });
  await conferirEstoques([[produto, 10]]);
});

test('cancela pedido confirmado e devolve todos os itens, inclusive produto desativado', async (t) => {
  const { pedido, confirmar, cancelar, criarProduto, criarItem } =
    await preparar(t);
  const primeiro = await criarProduto();
  const segundo = await criarProduto();
  await criarItem(primeiro, { quantidade: 2 });
  await criarItem(segundo, { quantidade: 3 });
  const { total } = await confirmar();
  await conferirEstoques([
    [primeiro, 8],
    [segundo, 7],
  ]);
  await segundo.update({ ativo: false });

  assert.deepEqual(await cancelar(), { id: pedido.id, status: 'cancelado' });
  await conferirPedido(pedido, 'cancelado', { total });
  await conferirEstoques([
    [primeiro, 10],
    [segundo, 10],
  ]);
});

test('rejeita cancelamento duplicado sem nova devolução', async (t) => {
  const { pedido, confirmar, cancelar, criarProduto, criarItem } =
    await preparar(t);
  const produto = await criarProduto();
  await criarItem(produto);

  await confirmar();
  await cancelar();
  await assert.rejects(cancelar, { status: 409 });
  await conferirPedido(pedido, 'cancelado');
  await conferirEstoques([[produto, 10]]);
});

test('outro cliente não pode confirmar nem cancelar o pedido', async (t) => {
  const { pedido, outroCliente, confirmar, criarProduto, criarItem } =
    await preparar(t);
  const produto = await criarProduto();
  await criarItem(produto);

  await assert.rejects(
    () => confirmarPedido(pedido.id, outroCliente.id, 'Nordeste'),
    { status: 403 },
  );
  await conferirPedido(pedido, 'aberto');
  await confirmar();
  await assert.rejects(() => cancelarPedido(pedido.id, outroCliente.id), {
    status: 403,
  });
  await conferirPedido(pedido, 'confirmado');
  await conferirEstoques([[produto, 9]]);
});

for (const [cenario, cupons, mensagem] of [
  ['três cupons', [{}, {}, {}], /máximo 2 cupons/],
  ['cupom vencido', [{ validade: '2000-01-01' }], /vencido/],
  ['cupom inativo', [{ ativo: false }], /inativo/],
]) {
  test(`rejeita ${cenario} sem efetuar a baixa`, async (t) => {
    const { pedido, confirmar, criarProduto, criarItem, aplicarCupom } =
      await preparar(t);
    const produto = await criarProduto();
    await criarItem(produto);
    for (const dados of cupons) await aplicarCupom(dados);

    await assert.rejects(confirmar, { status: 409, message: mensagem });
    await conferirPedido(pedido, 'aberto', { total: 0 });
    await conferirEstoques([[produto, 10]]);
  });
}

test('chave do banco impede repetir um cupom no mesmo pedido', async (t) => {
  const { pedido, confirmar, criarProduto, criarItem, aplicarCupom } =
    await preparar(t);
  await criarItem(await criarProduto());
  const cupom = await aplicarCupom();

  await assert.rejects(
    () =>
      PedidoCupom.create({
        pedido_id: pedido.id,
        cupom_id: cupom.id,
      }),
    UniqueConstraintError,
  );
  assert.equal(await PedidoCupom.count({ where: { pedido_id: pedido.id } }), 1);
  assert.equal((await confirmar()).descontos, 10);
});

test('limita desconto de dois cupons a 30% do subtotal', async (t) => {
  const { pedido, confirmar, criarProduto, criarItem, aplicarCupom } =
    await preparar(t);
  await criarItem(await criarProduto(), { preco_unitario: '200.00' });
  await aplicarCupom({ tipo: 'percentual', valor: 20 });
  await aplicarCupom({ valor: 50 });

  const { descontos } = await confirmar();
  assert.equal(descontos, 60);
  await conferirPedido(pedido, 'confirmado', {
    subtotal: 200,
    desconto: 60,
    frete: 26.5,
    total: 166.5,
  });
});

test('aplica frete grátis com cupom', async (t) => {
  const { pedido, confirmar, criarProduto, criarItem, aplicarCupom } =
    await preparar(t);
  await criarItem(await criarProduto());
  await aplicarCupom({ tipo: 'frete', valor: 0 });

  await confirmar();
  await conferirPedido(pedido, 'confirmado', { frete: 0, total: 120 });
});

test('aplica frete grátis no limiar de R$ 300 após desconto', async (t) => {
  const { pedido, confirmar, criarProduto, criarItem, aplicarCupom } =
    await preparar(t);
  await criarItem(await criarProduto(), { preco_unitario: '310.00' });
  await aplicarCupom();

  await confirmar();
  await conferirPedido(pedido, 'confirmado', {
    desconto: 10,
    frete: 0,
    total: 300,
  });
});

test('preserva preço e taxas fracionárias do item histórico', async (t) => {
  const { pedido, confirmar, criarProduto, criarItem } = await preparar(t);
  const produto = await criarProduto({ preco: '500.00' });
  const item = await criarItem(produto, {
    aliquota_aplicada: '12.75',
    comissao_aplicada: '8.50',
  });

  const { comissao, repasses } = await confirmar();
  await conferirPedido(pedido, 'confirmado', {
    subtotal: 120,
    tributos: 15.3,
    total: 146.5,
  });
  assert.equal(comissao, 10.2);
  assert.equal(repasses[0].repasse, 109.8);
  await item.reload();
  assert.equal(Number(item.preco_unitario), 120);
  assert.equal(Number(item.aliquota_aplicada), 12.75);
  assert.equal(Number(item.comissao_aplicada), 8.5);
});

test('reproduz os valores do pedido de referência da rubrica', async (t) => {
  const { criar, pedido, confirmar, criarProduto, criarItem, aplicarCupom } =
    await preparar(t);

  for (const [nomeLoja, categoria, preco] of [
    ['TechBahia', 'eletronicos', 120],
    ['Livraria Sol', 'livros', 80],
  ]) {
    const usuario = await criar(Usuario, {
      email: `${randomUUID()}@example.test`,
      senha: 'registro temporário de integração',
      papel: 'vendedor',
    });
    const vendedor = await criar(Vendedor, {
      usuario_id: usuario.id,
      nome_loja: nomeLoja,
      cnpj: String(randomInt(10 ** 14)).padStart(14, '0'),
    });
    const aliquota = TRIBUTOS_POR_CATEGORIA[categoria] * 100;
    const comissao = COMISSOES_POR_CATEGORIA[categoria] * 100;
    const categoriaBanco = await criar(Categoria, {
      nome: `${categoria}-${randomUUID()}`,
      aliquota,
      comissao,
    });
    const produto = await criarProduto({
      vendedor_id: vendedor.id,
      categoria_id: categoriaBanco.id,
      preco,
    });
    await criarItem(produto, {
      preco_unitario: preco,
      aliquota_aplicada: aliquota,
      comissao_aplicada: comissao,
    });
  }

  await aplicarCupom({ tipo: 'percentual', valor: 10 });
  await aplicarCupom({ valor: 15 });
  const resultado = await confirmar();

  await conferirPedido(pedido, 'confirmado', {
    subtotal: 200,
    desconto: 35,
    frete: 28,
    total: 193,
    tributos: 14.4,
  });
  assert.equal(resultado.comissao, 21.6);
  assert.deepEqual(
    Object.fromEntries(
      resultado.repasses.map(({ vendedor, repasse }) => [vendedor, repasse]),
    ),
    { TechBahia: 110.4, 'Livraria Sol': 68 },
  );
});

test('duas confirmações disparadas juntas disputam a última unidade', async (t) => {
  const { criar, pedido, cliente, confirmar, criarProduto, criarItem } =
    await preparar(t);
  const produto = await criarProduto({ estoque: 1 });
  await criarItem(produto);
  const outroPedido = await criar(Pedido, { cliente_id: cliente.id });
  await criarItem(produto, { pedido_id: outroPedido.id });

  const resultados = await Promise.allSettled([
    confirmar(),
    confirmarPedido(outroPedido.id, cliente.id, 'Nordeste'),
  ]);

  assert.deepEqual(resultados.map(({ status }) => status).sort(), [
    'fulfilled',
    'rejected',
  ]);
  assert.equal(
    resultados.find(({ status }) => status === 'rejected').reason.status,
    409,
  );
  await pedido.reload();
  await outroPedido.reload();
  assert.deepEqual([pedido.status, outroPedido.status].sort(), [
    'aberto',
    'confirmado',
  ]);
  await conferirEstoques([[produto, 0]]);
});

test('dois cancelamentos disparados juntos devolvem estoque uma vez', async (t) => {
  const { pedido, confirmar, cancelar, criarProduto, criarItem } =
    await preparar(t);
  const produto = await criarProduto();
  await criarItem(produto);
  await confirmar();

  const resultados = await Promise.allSettled([cancelar(), cancelar()]);

  assert.deepEqual(resultados.map(({ status }) => status).sort(), [
    'fulfilled',
    'rejected',
  ]);
  assert.equal(
    resultados.find(({ status }) => status === 'rejected').reason.status,
    409,
  );
  await conferirPedido(pedido, 'cancelado');
  await conferirEstoques([[produto, 10]]);
});
