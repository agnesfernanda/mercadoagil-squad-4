import {
  LIMITE_CUPONS_POR_PEDIDO,
  TETO_DESCONTO_PERCENTUAL,
  FRETE_GRATIS_A_PARTIR_DE,
  FRETE_POR_REGIAO,
  FRETE_POR_UNIDADE,
  TRIBUTOS_POR_CATEGORIA,
  COMISSOES_POR_CATEGORIA,
} from '../config/regras.js';

import {
  arredondarFracao,
  formatarReais,
  fracaoDecimal,
  paraCentavos,
  arredondarDinheiro,
} from '../utils/dinheiro.js';

export class ErroCalculoPedido extends RangeError {}

function numeroNaoNegativo(valor) {
  const numero =
    typeof valor === 'string' && /^\d+(?:\.\d+)?$/.test(valor)
      ? Number(valor)
      : valor;
  return Number.isFinite(numero) && numero >= 0 ? numero : null;
}

function conferirCentavos(centavos) {
  const numero = Number(centavos);
  if (!Number.isSafeInteger(numero) || paraCentavos(numero / 100) !== numero) {
    throw new ErroCalculoPedido('Valor monetário acima do limite de cálculo.');
  }
  return numero;
}

function precoValido({ precoUnitario, quantidade }) {
  const preco = numeroNaoNegativo(precoUnitario);
  if (preco === null) throw new ErroCalculoPedido('Preço unitário inválido.');
  if (!Number.isSafeInteger(quantidade) || quantidade <= 0) {
    throw new ErroCalculoPedido('Quantidade do item inválida.');
  }
  return preco;
}

export function valorDoItem(item) {
  const valor = precoValido(item) * item.quantidade;
  conferirCentavos(paraCentavos(valor));
  return valor;
}

// Preço em reais vezes um percentual inteiro já resulta em centavos fracionários.
// Todos os divisores são potências de dez, então o maior é múltiplo dos demais.
export function centavosDosItens(itens, percentual = () => 100) {
  const parcelas = itens.map((item) => {
    precoValido(item);
    const { numerador, divisor } = fracaoDecimal(item.precoUnitario);

    const taxa = fracaoDecimal(percentual(item));

    return {
      numerador: numerador * BigInt(item.quantidade) * taxa.numerador,
      divisor: divisor * taxa.divisor,
    };
  });
  const divisor = parcelas.reduce(
    (maior, parcela) => (parcela.divisor > maior ? parcela.divisor : maior),
    1n,
  );
  const soma = parcelas.reduce(
    (total, parcela) => total + parcela.numerador * (divisor / parcela.divisor),
    0n,
  );
  return conferirCentavos(arredondarFracao(soma, divisor));
}

export const subtotalDe = (itens) => centavosDosItens(itens) / 100;

function valorDescontoDoCupom(cupom) {
  if (numeroNaoNegativo(cupom.valor) === null) return null;
  const fracao = fracaoDecimal(cupom.valor);
  return cupom.tipo === 'percentual' && fracao.numerador > 100n * fracao.divisor
    ? null
    : fracao;
}

function valorDoCupom(cupom) {
  const valor = valorDescontoDoCupom(cupom);
  if (valor === null) {
    throw new ErroCalculoPedido(`Valor do cupom ${cupom.codigo} inválido.`);
  }
  return valor;
}

export function calcularDescontos(subtotal, cupons) {
  const valorSubtotal = numeroNaoNegativo(subtotal);
  if (valorSubtotal === null) throw new ErroCalculoPedido('Subtotal inválido.');
  const subtotalCentavos = BigInt(conferirCentavos(paraCentavos(subtotal)));

  // 1) Percentuais, em sequência sobre o restante
  const aposPercentuais = cupons
    .filter((cupom) => cupom.tipo === 'percentual')
    .reduce((restante, cupom) => {
      const { numerador, divisor } = valorDoCupom(cupom);
      const base = divisor * 100n;
      return arredondarFracao(restante * (base - numerador), base);
    }, subtotalCentavos);

  // 2) Fixos, descontando o valor em reais sem passar de zero
  const aposFixos = cupons
    .filter((cupom) => cupom.tipo === 'fixo')
    .reduce((restante, cupom) => {
      const { numerador, divisor } = valorDoCupom(cupom);
      const saldo = restante * divisor - numerador * 100n;
      return saldo < 0n ? 0n : arredondarFracao(saldo, divisor);
    }, aposPercentuais);

  // 3) Teto: os descontos sobre os itens nunca passam de 30% do subtotal
  const percentualTeto = Math.round(TETO_DESCONTO_PERCENTUAL * 100);
  const tetoCentavos = (subtotalCentavos * BigInt(percentualTeto)) / 100n;
  const descontoAplicado = subtotalCentavos - aposFixos;
  const descontoCentavos =
    descontoAplicado < tetoCentavos ? descontoAplicado : tetoCentavos;
  const descontos = conferirCentavos(descontoCentavos) / 100;
  const valorComDescontos =
    conferirCentavos(subtotalCentavos - descontoCentavos) / 100;

  return { descontos, valorComDescontos };
}

export function validarCupons(lista, itens) {
  const subtotal = subtotalDe(itens);
  const agora = new Date();

  const codigos = lista.map((cupom) => cupom.codigo);
  const repetidos = [
    ...new Set(
      codigos.filter((codigo, indice) => codigos.indexOf(codigo) !== indice),
    ),
  ];
  const naoCumulativo = lista.find((cupom) => !cupom.cumulativo);

  const erroLimite =
    lista.length > LIMITE_CUPONS_POR_PEDIDO
      ? [`O pedido aceita no máximo ${LIMITE_CUPONS_POR_PEDIDO} cupons.`]
      : [];

  const erroRepetido = repetidos.map(
    (codigo) => `O cupom ${codigo} já está no pedido.`,
  );

  const erroCumulativo =
    lista.length > 1 && naoCumulativo
      ? [
          `O cupom ${naoCumulativo.codigo} não é cumulativo e só pode ser usado sozinho.`,
        ]
      : [];

  const errosPorCupom = lista.flatMap((cupom) => {
    const erros = [];
    const minimo = numeroNaoNegativo(cupom.valorMinimo);

    if (cupom.ativo === false)
      erros.push(`O cupom ${cupom.codigo} está inativo.`);
    if (!(new Date(cupom.validade) > agora)) {
      erros.push(`O cupom ${cupom.codigo} está vencido.`);
    }
    if (minimo === null) {
      erros.push(`O cupom ${cupom.codigo} tem valor mínimo inválido.`);
    } else if (subtotal < minimo) {
      erros.push(
        `O cupom ${cupom.codigo} exige subtotal mínimo de ${formatarReais(minimo)}.`,
      );
    }
    if (
      (cupom.tipo === 'percentual' || cupom.tipo === 'fixo') &&
      valorDescontoDoCupom(cupom) === null
    ) {
      erros.push(`O cupom ${cupom.codigo} tem valor inválido.`);
    }
    return erros;
  });

  return [...erroLimite, ...erroRepetido, ...erroCumulativo, ...errosPorCupom];
}

export function calcularFrete(
  valorComDescontos,
  cupons,
  regiaoEntrega,
  unidades,
) {
  if (
    typeof regiaoEntrega !== 'string' ||
    !Object.hasOwn(FRETE_POR_REGIAO, regiaoEntrega)
  ) {
    throw new ErroCalculoPedido('Região de entrega inválida.');
  }
  if (!Number.isSafeInteger(unidades) || unidades < 0) {
    throw new ErroCalculoPedido('Unidades para cálculo do frete inválidas.');
  }
  const base = numeroNaoNegativo(valorComDescontos);
  if (base === null)
    throw new ErroCalculoPedido('Valor com descontos inválido.');

  // 4) Frete: um só por pedido, grátis com cupom de frete ou a partir de R$ 300,00
  const temCupomFrete = cupons.some((cupom) => cupom.tipo === 'frete');
  const freteGratis = temCupomFrete || base >= FRETE_GRATIS_A_PARTIR_DE;
  const frete = freteGratis
    ? 0
    : conferirCentavos(
        paraCentavos(
          FRETE_POR_REGIAO[regiaoEntrega] + unidades * FRETE_POR_UNIDADE,
        ),
      ) / 100;

  return frete;
}

function taxaDoItem(item, campo, taxas) {
  if (!Object.hasOwn(item, campo)) {
    return Math.round(taxas[item.produto.categoria] * 100);
  }

  const taxa = numeroNaoNegativo(item[campo]);

  if (taxa === null || taxa > 100) {
    throw new ErroCalculoPedido('Taxa financeira inválida.');
  }

  return item[campo];
}

export function calcularPedido(itens, cupons, regiaoEntrega) {
  const subtotal = subtotalDe(itens);

  const unidades = itens.reduce((soma, { quantidade }) => soma + quantidade, 0);

  const { descontos, valorComDescontos } = calcularDescontos(subtotal, cupons);

  const frete = calcularFrete(
    valorComDescontos,
    cupons,
    regiaoEntrega,
    unidades,
  );

  const total = arredondarDinheiro(Math.max(0, valorComDescontos + frete));

  const tributos =
    centavosDosItens(itens, (item) =>
      taxaDoItem(item, 'aliquotaAplicada', TRIBUTOS_POR_CATEGORIA),
    ) / 100;

  const porVendedor = Object.groupBy(
    itens,
    ({ produto }) => produto.vendedor.cnpj,
  );

  const porVendedorEmCentavos = Object.entries(porVendedor).map(
    ([vendedorCnpj, itens]) => ({
      vendedor: itens[0].produto.vendedor.nomeLoja,
      vendedorCnpj,
      bruto: centavosDosItens(itens),
      comissao: centavosDosItens(itens, (item) =>
        taxaDoItem(item, 'comissaoAplicada', COMISSOES_POR_CATEGORIA),
      ),
    }),
  );

  const comissao =
    porVendedorEmCentavos.reduce((total, linha) => total + linha.comissao, 0) /
    100;

  const repasses = porVendedorEmCentavos.map((linha) => ({
    vendedor: linha.vendedor,
    vendedorCnpj: linha.vendedorCnpj,
    bruto: linha.bruto / 100,
    comissao: linha.comissao / 100,
    repasse: (linha.bruto - linha.comissao) / 100,
  }));

  return { subtotal, descontos, frete, tributos, total, comissao, repasses };
}
