-- ============================================================================
-- Relatórios Financeiros do MercadoÁgil 2.0 (PostgreSQL)
-- Regra geral: considerar apenas pedidos com status = 'confirmado'.
-- ============================================================================

-- 1. Faturamento total, quantidade de pedidos confirmados e ticket médio
-- Agrupa todos os pedidos confirmados para obter o total faturado, a contagem
-- de pedidos e o ticket médio (faturamento / quantidade de pedidos).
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
WHERE p.status = 'confirmado';

-- 2. Faturamento por categoria (sobre os itens antes dos descontos)
-- Faz JOIN entre itens_pedido, pedidos, produtos e categorias, filtrando apenas
-- pedidos confirmados e somando (quantidade * preco_unitario) por categoria.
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
ORDER BY faturamento_bruto DESC, c.nome ASC;

-- 3. Repasse por vendedor (valor bruto, comissão e valor a repassar)
-- Junta itens_pedido com pedidos confirmados, produtos, categorias e vendedores.
-- Calcula o valor bruto do vendedor, a comissão (sobre o valor bruto antes dos
-- descontos, conforme a regra do marketplace) e o repasse líquido (bruto - comissão).
-- Em tempo de execução, pode receber filtro opcional por vendedor (v.id = :vendedorId).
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
WHERE p.status = 'confirmado'
GROUP BY v.id, v.nome_loja
ORDER BY v.nome_loja ASC;

-- 4. Top 3 produtos mais vendidos (por quantidade)
-- Junta itens_pedido com pedidos confirmados e produtos, soma as quantidades
-- vendidas de cada produto e retorna os 3 maiores volumes.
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
LIMIT 3;-- ============================================================================
-- Relatórios Financeiros do MercadoÁgil 2.0 (PostgreSQL)
-- Regra geral: considerar apenas pedidos com status = 'confirmado'.
-- ============================================================================

-- 1. Faturamento total, quantidade de pedidos confirmados e ticket médio
-- Agrupa todos os pedidos confirmados para obter o total faturado, a contagem
-- de pedidos e o ticket médio (faturamento / quantidade de pedidos).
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
WHERE p.status = 'confirmado';

-- 2. Faturamento por categoria (sobre os itens antes dos descontos)
-- Faz JOIN entre itens_pedido, pedidos, produtos e categorias, filtrando apenas
-- pedidos confirmados e somando (quantidade * preco_unitario) por categoria.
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
ORDER BY faturamento_bruto DESC, c.nome ASC;

-- 3. Repasse por vendedor (valor bruto, comissão e valor a repassar)
-- Junta itens_pedido com pedidos confirmados, produtos, categorias e vendedores.
-- Calcula o valor bruto do vendedor, a comissão (sobre o valor bruto antes dos
-- descontos, conforme a regra do marketplace) e o repasse líquido (bruto - comissão).
-- Em tempo de execução, pode receber filtro opcional por vendedor (v.id = :vendedorId).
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
WHERE p.status = 'confirmado'
GROUP BY v.id, v.nome_loja
ORDER BY v.nome_loja ASC;

-- 4. Top 3 produtos mais vendidos (por quantidade)
-- Junta itens_pedido com pedidos confirmados e produtos, soma as quantidades
-- vendidas de cada produto e retorna os 3 maiores volumes.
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
LIMIT 3;