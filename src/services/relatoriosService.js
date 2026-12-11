import { QueryTypes } from 'sequelize';
import { sequelize } from '../config/db.js';
import { Vendedor } from '../models/sequelize/index.js';

function criarErro(status, mensagem) {
  const err = new Error(mensagem);
  err.status = status;
  return err;
}

export async function obterFaturamento() {
  const [linha] = await sequelize.query(
    `
      SELECT
        COALESCE(SUM(p.total), 0)::NUMERIC(12, 2) AS faturamento_total,
        COUNT(p.id)::INTEGER AS quantidade_pedidos,
        COALESCE(
          CASE
            WHEN COUNT(p.id) > 0 THEN SUM(p.total) / COUNT(p.id)
            ELSE 0
          END,
          0
        )::NUMERIC(12, 2) AS ticket_medio
      FROM pedidos p
      WHERE p.status = 'confirmado'
    `,
    { type: QueryTypes.SELECT }
  );

  return {
    faturamento_total: Number(linha?.faturamento_total ?? 0),
    quantidade_pedidos: Number(linha?.quantidade_pedidos ?? 0),
    ticket_medio: Number(linha?.ticket_medio ?? 0),
  };
}

export async function obterFaturamentoPorCategoria() {
  const linhas = await sequelize.query(
    `
      SELECT
        c.id AS categoria_id,
        c.nome AS categoria_nome,
        COALESCE(SUM(ip.quantidade * ip.preco_unitario), 0)::NUMERIC(12, 2) AS faturamento_bruto
      FROM itens_pedido ip
      INNER JOIN pedidos p ON p.id = ip.pedido_id
      INNER JOIN produtos pr ON pr.id = ip.produto_id
      INNER JOIN categorias c ON c.id = pr.categoria_id
      WHERE p.status = 'confirmado'
      GROUP BY c.id, c.nome
      ORDER BY faturamento_bruto DESC, c.nome ASC
    `,
    { type: QueryTypes.SELECT }
  );

  return linhas.map((item) => ({
    categoria_id: item.categoria_id,
    categoria_nome: item.categoria_nome,
    faturamento_bruto: Number(item.faturamento_bruto ?? 0),
  }));
}

export async function obterRepasse({ usuarioId, papel }) {
  let filtroVendedorSql = '';
  const replacements = {};

  if (papel === 'vendedor') {
    const vendedor = await Vendedor.findOne({
      where: { usuario_id: usuarioId },
      attributes: ['id'],
    });

    if (!vendedor) {
      throw criarErro(404, 'Perfil de vendedor não encontrado para o utilizador autenticado');
    }

    filtroVendedorSql = ' AND v.id = :vendedorId';
    replacements.vendedorId = vendedor.id;
  }

  const linhas = await sequelize.query(
    `
      SELECT
        v.id AS vendedor_id,
        v.nome_loja,
        COALESCE(SUM(ip.quantidade * ip.preco_unitario), 0)::NUMERIC(12, 2) AS valor_bruto,
        COALESCE(
          SUM((ip.quantidade * ip.preco_unitario) * (c.comissao / 100.0)),
          0
        )::NUMERIC(12, 2) AS comissao_total,
        COALESCE(
          SUM(
            (ip.quantidade * ip.preco_unitario)
            - ((ip.quantidade * ip.preco_unitario) * (c.comissao / 100.0))
          ),
          0
        )::NUMERIC(12, 2) AS valor_repasse
      FROM itens_pedido ip
      INNER JOIN pedidos p ON p.id = ip.pedido_id
      INNER JOIN produtos pr ON pr.id = ip.produto_id
      INNER JOIN categorias c ON c.id = pr.categoria_id
      INNER JOIN vendedores v ON v.id = pr.vendedor_id
      WHERE p.status = 'confirmado'${filtroVendedorSql}
      GROUP BY v.id, v.nome_loja
      ORDER BY v.nome_loja ASC
    `,
    {
      replacements,
      type: QueryTypes.SELECT,
    }
  );

  return linhas.map((item) => ({
    vendedor_id: item.vendedor_id,
    nome_loja: item.nome_loja,
    valor_bruto: Number(item.valor_bruto ?? 0),
    comissao_total: Number(item.comissao_total ?? 0),
    valor_repasse: Number(item.valor_repasse ?? 0),
  }));
}

export async function obterTopProdutos() {
  const linhas = await sequelize.query(
    `
      SELECT
        pr.id AS produto_id,
        pr.nome AS produto_nome,
        COALESCE(SUM(ip.quantidade), 0)::INTEGER AS quantidade_vendida
      FROM itens_pedido ip
      INNER JOIN pedidos p ON p.id = ip.pedido_id
      INNER JOIN produtos pr ON pr.id = ip.produto_id
      WHERE p.status = 'confirmado'
      GROUP BY pr.id, pr.nome
      ORDER BY quantidade_vendida DESC, pr.id ASC
      LIMIT 3
    `,
    { type: QueryTypes.SELECT }
  );

  return linhas.map((item) => ({
    produto_id: item.produto_id,
    produto_nome: item.produto_nome,
    quantidade_vendida: Number(item.quantidade_vendida ?? 0),
  }));
}