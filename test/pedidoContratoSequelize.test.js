import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  paraItemCalculo,
  paraCupomCalculo,
  paraDadosFinanceiros,
} from '../src/services/pedidoMapper.js';

import {
  subtotalDe,
  validarCupons,
  calcularDescontos,
} from '../src/services/pedidoService.js';

process.env.DATABASE_URL =
  'postgres://teste:teste@127.0.0.1:5432/mercadoagil_teste';

const { ItemPedido } = await import('../src/models/sequelize/ItemPedido.js');

const { Cupom } = await import('../src/models/sequelize/Cupom.js');

const { Pedido } = await import('../src/models/sequelize/Pedido.js');

test('calcula o subtotal utilizando uma instância do model ItemPedido', () => {
  const item = ItemPedido.build({
    pedido_id: 1,
    produto_id: 1,
    preco_unitario: '120.00',
    quantidade: 2,
    aliquota_aplicada: '12.00',
    comissao_aplicada: '8.00',
  });

  const itemAdaptado = paraItemCalculo(item);

  assert.equal(subtotalDe([itemAdaptado]), 240);
});

test('valida um cupom utilizando uma instância do Sequelize', () => {
  const cupom = Cupom.build({
    codigo: 'PDA15',
    tipo: 'fixo',
    valor: '15.00',
    validade: '2099-12-31',
    valor_minimo: '100.00',
    cumulativo: true,
    ativo: true,
  });

  const cupomAdaptado = paraCupomCalculo(cupom);

  const itens = [{ precoUnitario: '200.00', quantidade: 1 }];

  assert.deepEqual(validarCupons([cupomAdaptado], itens), []);

  assert.deepEqual(calcularDescontos(200, [cupomAdaptado]), {
    descontos: 15,
    valorComDescontos: 185,
  });
});

test('valida os dados financeiros no model Pedido do Sequelize', async () => {
  const calculo = {
    subtotal: 200,
    descontos: 35,
    frete: 28,
    tributos: 14.4,
    total: 193,
  };

  const dadosFinanceiros = paraDadosFinanceiros(calculo);

  const pedido = Pedido.build({
    cliente_id: 1,
    status: 'confirmado',
    ...dadosFinanceiros,
  });

  await pedido.validate();

  assert.equal(Number(pedido.subtotal), 200);
  assert.equal(Number(pedido.desconto), 35);
  assert.equal(Number(pedido.frete), 28);
  assert.equal(Number(pedido.tributos), 14.4);
  assert.equal(Number(pedido.total), 193);
});
