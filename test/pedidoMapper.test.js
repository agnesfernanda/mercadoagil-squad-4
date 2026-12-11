import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  paraItemCalculo,
  paraCupomCalculo,
  paraDadosFinanceiros,
  paraItemFinanceiro,
} from '../src/services/pedidoMapper.js';

import {
  subtotalDe,
  validarCupons,
  calcularDescontos,
} from '../src/services/pedidoService.js';

test('converte os campos do item para o contrato do service', () => {
  const itemBanco = {
    preco_unitario: '120.00',
    quantidade: 2,
  };

  const resultado = paraItemCalculo(itemBanco);

  assert.deepEqual(resultado, {
    precoUnitario: '120.00',
    quantidade: 2,
  });
});

test('calcula o subtotal de um item adaptado', () => {
  const itemBanco = {
    preco_unitario: '120.00',
    quantidade: 2,
  };

  const itemAdaptado = paraItemCalculo(itemBanco);

  assert.equal(subtotalDe([itemAdaptado]), 240);
});

const cupomBanco = {
  codigo: 'PDA15',
  tipo: 'fixo',
  valor: '15.00',
  validade: '2099-12-31',
  valor_minimo: '100.00',
  cumulativo: true,
  ativo: true,
};

test('converte os campos do cupom para o contrato do service', () => {
  const resultado = paraCupomCalculo(cupomBanco);

  assert.deepEqual(resultado, {
    codigo: 'PDA15',
    tipo: 'fixo',
    valor: '15.00',
    validade: '2099-12-31',
    valorMinimo: '100.00',
    cumulativo: true,
    ativo: true,
  });
});

test('valida um cupom adaptado', () => {
  const cupom = paraCupomCalculo(cupomBanco);
  const itens = [{ precoUnitario: '200.00', quantidade: 1 }];

  assert.deepEqual(validarCupons([cupom], itens), []);
});

test('calcula o desconto de um cupom adaptado', () => {
  const cupom = paraCupomCalculo(cupomBanco);

  assert.deepEqual(calcularDescontos(200, [cupom]), {
    descontos: 15,
    valorComDescontos: 185,
  });
});

test('preserva a informação de cupom inativo', () => {
  const cupom = paraCupomCalculo({
    ...cupomBanco,
    ativo: false,
  });

  const itens = [{ precoUnitario: '200.00', quantidade: 1 }];

  assert.deepEqual(validarCupons([cupom], itens), [
    'O cupom PDA15 está inativo.',
  ]);
});

test('converte os resultados financeiros para o contrato do Sequelize', () => {
  const calculo = {
    subtotal: 200,
    descontos: 35,
    frete: 28,
    tributos: 14.4,
    total: 193,
    comissao: 21.6,
    repasses: [
      { vendedor: 'TechBahia', repasse: 110.4 },
      { vendedor: 'Livraria Sol', repasse: 68 },
    ],
  };

  const resultado = paraDadosFinanceiros(calculo);

  assert.deepEqual(resultado, {
    subtotal: 200,
    desconto: 35,
    frete: 28,
    tributos: 14.4,
    total: 193,
  });
});

test('adapta os dados financeiros do item para o service', () => {
  const item = {
    preco_unitario: '120.00',
    quantidade: 1,
    aliquota_aplicada: '12.00',
    comissao_aplicada: '8.00',
    produto: {
      categoria: {
        nome: 'Eletronicos',
      },
      vendedor: {
        nome_loja: 'TechBahia',
        cnpj: '11222333000181',
      },
    },
  };

  assert.deepEqual(paraItemFinanceiro(item), {
    precoUnitario: '120.00',
    quantidade: 1,
    aliquotaAplicada: '12.00',
    comissaoAplicada: '8.00',
    produto: {
      categoria: 'Eletronicos',
      vendedor: {
        nomeLoja: 'TechBahia',
        cnpj: '11222333000181',
      },
    },
  });
});
