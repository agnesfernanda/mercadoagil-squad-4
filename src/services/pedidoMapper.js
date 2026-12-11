export function paraItemCalculo(item) {
  return {
    precoUnitario: item.preco_unitario,
    quantidade: item.quantidade,
  };
}

export function paraCupomCalculo(cupom) {
  return {
    codigo: cupom.codigo,
    tipo: cupom.tipo,
    valor: cupom.valor,
    validade: cupom.validade,
    valorMinimo: cupom.valor_minimo,
    cumulativo: cupom.cumulativo,
    ativo: cupom.ativo,
  };
}

export function paraDadosFinanceiros(calculo) {
  return {
    subtotal: calculo.subtotal,
    desconto: calculo.descontos,
    frete: calculo.frete,
    tributos: calculo.tributos,
    total: calculo.total,
  };
}

export function paraItemFinanceiro(item) {
  const produto = item.produto;

  return {
    ...paraItemCalculo(item),
    aliquotaAplicada: item.aliquota_aplicada,
    comissaoAplicada: item.comissao_aplicada,
    produto: {
      categoria: produto.categoria.nome,
      vendedor: {
        nomeLoja: produto.vendedor.nome_loja,
        cnpj: produto.vendedor.cnpj,
      },
    },
  };
}
