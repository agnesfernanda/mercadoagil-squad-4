import { sequelize } from '../config/db.js';

import { ErroHttp } from '../middlewares/erros.js';

import {
  Pedido,
  ItemPedido,
  Produto,
  Cupom,
} from '../models/sequelize/index.js';

import { calcularPedido, validarCupons } from './pedidoService.js';

import {
  paraItemFinanceiro,
  paraCupomCalculo,
  paraDadosFinanceiros,
} from './pedidoMapper.js';

async function buscarPedidoBloqueado(pedidoId, clienteId, transaction) {
  const pedido = await Pedido.findByPk(pedidoId, {
    transaction,
    lock: transaction.LOCK.UPDATE,
  });

  if (!pedido) {
    throw new ErroHttp(404, 'Pedido não encontrado.');
  }

  if (pedido.cliente_id !== clienteId) {
    throw new ErroHttp(403, 'Você não tem permissão para acessar este pedido.');
  }

  return pedido;
}

function buscarProdutosBloqueados(itens, transaction, include = []) {
  // As duas operações bloqueiam os produtos na mesma ordem.
  return Produto.findAll({
    where: { id: itens.map((item) => item.produto_id) },
    include,
    order: [['id', 'ASC']],
    transaction,
    lock: {
      level: transaction.LOCK.UPDATE,
      of: Produto,
    },
  });
}

// Identidade e região devem vir do contexto confiável do servidor.
export async function confirmarPedido(pedidoId, clienteId, regiaoEntrega) {
  return sequelize.transaction(async (transaction) => {
    const pedido = await buscarPedidoBloqueado(
      pedidoId,
      clienteId,
      transaction,
    );

    if (pedido.status !== 'aberto') {
      throw new ErroHttp(409, 'O pedido não está aberto.');
    }

    const itens = await ItemPedido.findAll({
      where: { pedido_id: pedido.id },
      transaction,
    });

    if (itens.length === 0) {
      throw new ErroHttp(409, 'Não é possível confirmar um pedido vazio.');
    }

    const produtos = await buscarProdutosBloqueados(itens, transaction, [
      'categoria',
      'vendedor',
    ]);

    const produtosPorId = new Map(
      produtos.map((produto) => [produto.id, produto]),
    );

    const faltas = [];

    for (const item of itens) {
      const produto = produtosPorId.get(item.produto_id);

      if (!produto?.ativo) {
        faltas.push(`Produto ${item.produto_id} indisponível.`);
      } else if (produto.estoque < item.quantidade) {
        faltas.push(
          `Estoque insuficiente: ${produto.nome} ` +
            `(pedido ${item.quantidade}, disponível ${produto.estoque})`,
        );
      }
    }

    if (faltas.length > 0) {
      throw new ErroHttp(409, faltas.join('; '));
    }

    const itensFinanceiros = itens.map((item) =>
      paraItemFinanceiro({
        ...item.get({ plain: true }),
        produto: produtosPorId.get(item.produto_id),
      }),
    );

    const cuponsBanco = await pedido.getCupons({
      order: [['id', 'ASC']],
      transaction,
      lock: { level: transaction.LOCK.SHARE, of: Cupom },
    });
    const cupons = cuponsBanco.map(paraCupomCalculo);

    const errosCupons = validarCupons(cupons, itensFinanceiros);

    if (errosCupons.length > 0) {
      throw new ErroHttp(409, errosCupons.join('; '));
    }

    const calculo = calcularPedido(itensFinanceiros, cupons, regiaoEntrega);

    for (const item of itens) {
      const produto = produtosPorId.get(item.produto_id);

      await produto.update(
        { estoque: produto.estoque - item.quantidade },
        { transaction },
      );
    }

    await pedido.update(
      {
        ...paraDadosFinanceiros(calculo),
        status: 'confirmado',
      },
      { transaction },
    );

    return {
      id: pedido.id,
      status: pedido.status,
      ...calculo,
    };
  });
}

export async function cancelarPedido(pedidoId, clienteId) {
  return sequelize.transaction(async (transaction) => {
    const pedido = await buscarPedidoBloqueado(
      pedidoId,
      clienteId,
      transaction,
    );

    if (pedido.status === 'cancelado') {
      throw new ErroHttp(409, 'O pedido já está cancelado.');
    }

    if (pedido.status === 'confirmado') {
      const itens = await ItemPedido.findAll({
        where: { pedido_id: pedido.id },
        transaction,
      });
      const produtos = await buscarProdutosBloqueados(itens, transaction);

      if (produtos.length !== itens.length) {
        throw new ErroHttp(409, 'Há produtos indisponíveis para devolução.');
      }

      const quantidadePorProduto = new Map(
        itens.map((item) => [item.produto_id, item.quantidade]),
      );
      for (const produto of produtos) {
        await produto.update(
          { estoque: produto.estoque + quantidadePorProduto.get(produto.id) },
          { transaction },
        );
      }
    }

    await pedido.update({ status: 'cancelado' }, { transaction });
    return { id: pedido.id, status: pedido.status };
  });
}
