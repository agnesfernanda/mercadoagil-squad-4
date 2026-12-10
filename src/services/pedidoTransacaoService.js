import { sequelize } from '../config/db.js';

import { ErroHttp } from '../middlewares/erros.js';

import {
  Pedido,
  ItemPedido,
  Produto,
  Cupom,
  Cliente,
  PedidoCupom,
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

const ufsPorRegiao = {
  Norte: ['AC', 'AP', 'AM', 'PA', 'RO', 'RR', 'TO'],
  Nordeste: ['AL', 'BA', 'CE', 'MA', 'PB', 'PE', 'PI', 'RN', 'SE'],
  'Centro-Oeste': ['DF', 'GO', 'MT', 'MS'],
  Sudeste: ['ES', 'MG', 'RJ', 'SP'],
  Sul: ['PR', 'RS', 'SC'],
};

export async function buscarClienteAutenticado(usuarioId) {
  const cliente = await Cliente.findOne({ where: { usuario_id: usuarioId } });
  if (!cliente) throw new ErroHttp(403, 'Usuário sem cadastro de cliente.');
  return cliente;
}

export function regiaoDoCliente(cliente) {
  const regiao = Object.keys(ufsPorRegiao).find((nome) =>
    ufsPorRegiao[nome].includes(cliente.uf),
  );
  if (!regiao) throw new ErroHttp(409, 'UF de entrega inválida no cadastro.');
  return regiao;
}

function dadosFinanceirosDoPedido(calculo) {
  const dados = paraDadosFinanceiros(calculo);
  if (Object.values(dados).some((valor) => valor > 99999999.99)) {
    throw new ErroHttp(409, 'O valor do pedido excede o limite permitido.');
  }
  return dados;
}

export async function criarPedido(cliente, { itens, cupons }) {
  return sequelize.transaction(async (transaction) => {
    const produtos = await buscarProdutosBloqueados(
      itens.map(({ produtoId }) => ({ produto_id: produtoId })),
      transaction,
      ['categoria', 'vendedor'],
    );
    const produtosPorId = new Map(
      produtos.map((produto) => [produto.id, produto]),
    );
    const linhas = itens.map(({ produtoId, quantidade }) => {
      const produto = produtosPorId.get(produtoId);
      if (!produto)
        throw new ErroHttp(404, `Produto ${produtoId} não encontrado.`);
      if (!produto.ativo || produto.estoque < quantidade) {
        throw new ErroHttp(
          409,
          `Produto ${produtoId} indisponível na quantidade solicitada.`,
        );
      }
      return {
        produto,
        produto_id: produtoId,
        quantidade,
        preco_unitario: produto.preco,
        aliquota_aplicada: produto.categoria.aliquota,
        comissao_aplicada: produto.categoria.comissao,
      };
    });

    const cuponsBanco = await Cupom.findAll({
      where: { codigo: cupons },
      order: [['id', 'ASC']],
      transaction,
      lock: transaction.LOCK.SHARE,
    });
    const cuponsPorCodigo = new Map(
      cuponsBanco.map((cupom) => [cupom.codigo, cupom]),
    );
    if (cupons.some((codigo) => !cuponsPorCodigo.has(codigo))) {
      throw new ErroHttp(404, 'Cupom não encontrado.');
    }
    const itensFinanceiros = linhas.map(paraItemFinanceiro);
    const cuponsFinanceiros = cupons.map((codigo) =>
      paraCupomCalculo(cuponsPorCodigo.get(codigo)),
    );
    const erros = validarCupons(cuponsFinanceiros, itensFinanceiros);
    if (erros.length > 0) throw new ErroHttp(409, erros.join('; '));

    const calculo = calcularPedido(
      itensFinanceiros,
      cuponsBanco.map(paraCupomCalculo),
      regiaoDoCliente(cliente),
    );
    const pedido = await Pedido.create(
      { cliente_id: cliente.id, ...dadosFinanceirosDoPedido(calculo) },
      { transaction },
    );
    await ItemPedido.bulkCreate(
      linhas.map(({ produto, ...linha }) => ({
        ...linha,
        pedido_id: pedido.id,
      })),
      { transaction, validate: true },
    );
    if (cuponsBanco.length > 0) {
      await PedidoCupom.bulkCreate(
        cuponsBanco.map(({ id }) => ({ pedido_id: pedido.id, cupom_id: id })),
        { transaction },
      );
    }
    return { id: pedido.id, status: pedido.status, ...calculo };
  });
}

export async function aplicarCupom(pedidoId, cliente, codigo) {
  return sequelize.transaction(async (transaction) => {
    const pedido = await buscarPedidoBloqueado(
      pedidoId,
      cliente.id,
      transaction,
    );
    if (pedido.status !== 'aberto') {
      throw new ErroHttp(409, 'O pedido não está aberto.');
    }

    const cupom = await Cupom.findOne({
      where: { codigo },
      transaction,
      lock: transaction.LOCK.SHARE,
    });
    if (!cupom) throw new ErroHttp(404, 'Cupom não encontrado.');

    const cuponsAtuais = await pedido.getCupons({
      transaction,
      lock: { level: transaction.LOCK.SHARE, of: Cupom },
    });
    const cupons = [...cuponsAtuais, cupom]
      .sort((a, b) => a.id - b.id)
      .map(paraCupomCalculo);
    const itens = await ItemPedido.findAll({
      where: { pedido_id: pedido.id },
      include: [{ association: 'produto', include: ['categoria', 'vendedor'] }],
      transaction,
    });
    const itensFinanceiros = itens.map(paraItemFinanceiro);
    const erros = validarCupons(cupons, itensFinanceiros);
    if (erros.length > 0) throw new ErroHttp(409, erros.join('; '));

    const calculo = calcularPedido(
      itensFinanceiros,
      cupons,
      regiaoDoCliente(cliente),
    );
    await PedidoCupom.create(
      { pedido_id: pedido.id, cupom_id: cupom.id },
      { transaction },
    );
    await pedido.update(dadosFinanceirosDoPedido(calculo), { transaction });
    return { id: pedido.id, status: pedido.status, ...calculo };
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
