import {
  Cliente,
  Produto,
  Pedido,
  ItemPedido,
  Cupom,
  PedidoCupom,
} from '../../src/models/sequelize/index.js';

import { sequelize } from '../../src/config/db.js';

const transaction = await sequelize.transaction();

try {
  const cliente = await Cliente.findOne({ transaction });
  const produto = await Produto.findOne({
    include: ['categoria'],
    transaction,
  });
  const cupom = await Cupom.findOne({ transaction });

  const pedido = await Pedido.create({
    cliente_id: cliente.id,
  }, { transaction });

  await ItemPedido.create({
    pedido_id: pedido.id,
    produto_id: produto.id,
    quantidade: 1,
    preco_unitario: produto.preco,
    aliquota_aplicada: produto.categoria.aliquota,
    comissao_aplicada: produto.categoria.comissao,
  }, { transaction });

  await PedidoCupom.create({
    pedido_id: pedido.id,
    cupom_id: cupom.id,
  }, { transaction });

  const resultado = await Pedido.findByPk(pedido.id, {
    include: ['produtos', 'cupons'],
    transaction,
  });

  console.log('Pedido:', resultado.id);
  console.log('Produtos:', resultado.produtos.map(p => p.nome));
  console.log('Cupons:', resultado.cupons.map(c => c.codigo));

  if (resultado.produtos.length !== 1 || resultado.cupons.length !== 1) {
    throw new Error('Falha nas associacoes');
  }

  console.log('Associacoes N:N funcionando corretamente');

} finally {
  await transaction.rollback();
  await sequelize.close();
}