import {
    LIMITE_CUPONS_POR_PEDIDO,
    TETO_DESCONTO_PERCENTUAL,
    FRETE_GRATIS_A_PARTIR_DE,
    FRETE_POR_REGIAO,
    FRETE_POR_UNIDADE,
} from '../config/regras.js';

import {
    arredondarDinheiro,
    formatarReais,
    paraCentavos,
} from '../utils/dinheiro.js';

export const valorDoItem = ({ precoUnitario, quantidade }) =>
    precoUnitario * quantidade;

export const subtotalDe = (itens) =>
    arredondarDinheiro(
        itens.reduce((soma, item) => soma + valorDoItem(item), 0),
    );

export function calcularDescontos(subtotal, cupons) {
    // 1) Percentuais, em sequência sobre o restante
    const aposPercentuais = cupons
        .filter((cupom) => cupom.tipo === 'percentual')
        .reduce(
            (restante, cupom) =>
                arredondarDinheiro(restante * (1 - cupom.valor / 100)),
            subtotal,
        );

    // 2) Fixos, descontando o valor em reais sem passar de zero
    const aposFixos = cupons
        .filter((cupom) => cupom.tipo === 'fixo')
        .reduce(
            (restante, cupom) =>
                Math.max(0, arredondarDinheiro(restante - cupom.valor)),
            aposPercentuais,
        );

    // 3) Teto: os descontos sobre os itens nunca passam de 30% do subtotal
    const subtotalCentavos = paraCentavos(subtotal);
    const percentualTeto = Math.round(TETO_DESCONTO_PERCENTUAL * 100);
    const tetoCentavos = Math.floor((subtotalCentavos * percentualTeto) / 100);
    const descontoCentavos = Math.min(
        subtotalCentavos - paraCentavos(aposFixos),
        tetoCentavos,
    );
    const descontos = descontoCentavos / 100;
    const valorComDescontos = (subtotalCentavos - descontoCentavos) / 100;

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

    const errosPorCupom = lista.flatMap((cupom) => [
        ...(new Date(cupom.validade) > agora
            ? []
            : [`O cupom ${cupom.codigo} está vencido.`]),

        ...(subtotal >= cupom.valorMinimo
            ? []
            : [
                `O cupom ${cupom.codigo} exige subtotal mínimo de ${formatarReais(cupom.valorMinimo)}.`,
            ]),
    ]);

    return [
        ...erroLimite,
        ...erroRepetido,
        ...erroCumulativo,
        ...errosPorCupom,
    ];
}

export function calcularFrete(
    valorComDescontos,
    cupons,
    regiaoEntrega,
    unidades
) {
    // 4) Frete: um só por pedido, grátis com cupom de frete ou a partir de R$ 300,00
    const temCupomFrete = cupons.some((cupom) => cupom.tipo === 'frete');
    const freteGratis =
        temCupomFrete || valorComDescontos >= FRETE_GRATIS_A_PARTIR_DE;
    const frete = freteGratis
        ? 0
        : arredondarDinheiro(
            FRETE_POR_REGIAO[regiaoEntrega] +
            unidades * FRETE_POR_UNIDADE,
        );

    return frete;
}