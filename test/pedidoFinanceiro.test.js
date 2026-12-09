import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  calcularPedido,
  ErroCalculoPedido,
} from '../src/services/pedidoService.js';

const item = {
  precoUnitario: '120.00',
  quantidade: 1,
  aliquotaAplicada: '12.75',
  comissaoAplicada: '8.50',
  produto: {
    categoria: 'eletronicos',
    vendedor: {
      nomeLoja: 'TechBahia',
      cnpj: '11222333000181',
    },
  },
};

test('calcula taxas históricas com percentuais fracionários', () => {
  const resultado = calcularPedido([item], [], 'Nordeste');

  assert.equal(resultado.tributos, 15.3);
  assert.equal(resultado.comissao, 10.2);
  assert.equal(resultado.repasses[0].repasse, 109.8);
});

test('preserva taxas históricas de zero por cento', () => {
  const itemSemTaxas = {
    ...item,
    aliquotaAplicada: '0.00',
    comissaoAplicada: '0.00',
  };

  const resultado = calcularPedido([itemSemTaxas], [], 'Nordeste');

  assert.equal(resultado.tributos, 0);
  assert.equal(resultado.comissao, 0);
  assert.equal(resultado.repasses[0].repasse, 120);
});

test('rejeita taxa financeira superior a 100%', () => {
  const itemInvalido = {
    ...item,
    comissaoAplicada: '101.00',
  };

  assert.throws(
    () => calcularPedido([itemInvalido], [], 'Nordeste'),
    ErroCalculoPedido,
  );
});
