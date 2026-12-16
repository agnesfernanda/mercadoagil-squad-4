import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  calcularDescontos,
  calcularFrete,
  subtotalDe,
  validarCupons,
  valorDoItem,
} from '../src/services/pedidoService.js';

const item = { precoUnitario: '120.00', quantidade: 2 };
const cupom = {
  codigo: 'PDA15',
  tipo: 'fixo',
  valor: '15.00',
  valorMinimo: '15.00',
  validade: '2099-12-31',
  cumulativo: true,
};

test('calcula preço decimal e rejeita item fora do contrato do domínio', () => {
  assert.equal(valorDoItem(item), 240);
  assert.equal(subtotalDe([item]), 240);
  assert.throws(
    () => valorDoItem({ preco_unitario: '120.00', quantidade: 2 }),
    /Preço/,
  );
  for (const precoUnitario of ['', null, 'abc', '-1.00', Infinity]) {
    assert.throws(() => valorDoItem({ ...item, precoUnitario }), /Preço/);
  }
  for (const quantidade of [0, -1, 1.5, '2', Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => valorDoItem({ ...item, quantidade }), /Quantidade/);
  }
  assert.throws(
    () => subtotalDe([{ precoUnitario: 1e14, quantidade: 1 }]),
    /limite/,
  );
});

test('formata o mínimo decimal e rejeita mínimo inválido', () => {
  const itens = [{ precoUnitario: 10, quantidade: 1 }];
  assert.deepEqual(validarCupons([cupom], itens), [
    'O cupom PDA15 exige subtotal mínimo de R$ 15,00.',
  ]);
  assert.deepEqual(validarCupons([{ ...cupom, valorMinimo: 'abc' }], itens), [
    'O cupom PDA15 tem valor mínimo inválido.',
  ]);
});

test('soma subtotais decimais sem perder o meio centavo na multiplicação', () => {
  assert.equal(subtotalDe([{ precoUnitario: 1.005, quantidade: 3 }]), 3.02);
  assert.equal(subtotalDe([{ precoUnitario: '10.075', quantidade: 7 }]), 70.53);
  assert.equal(
    subtotalDe([
      { precoUnitario: 0.004, quantidade: 1 },
      { precoUnitario: 0.001, quantidade: 1 },
    ]),
    0.01,
  );
});

test('arredonda o saldo dos cupons em centavos e mantém a ordem de aplicação', () => {
  const percentual = { ...cupom, tipo: 'percentual', valor: '5.00' };
  assert.deepEqual(calcularDescontos(2.3, [percentual]), {
    descontos: 0.11,
    valorComDescontos: 2.19,
  });
  assert.deepEqual(calcularDescontos(10.08, [{ ...cupom, valor: 0.005 }]), {
    descontos: 0,
    valorComDescontos: 10.08,
  });
  assert.deepEqual(
    calcularDescontos(2.3, [{ ...cupom, valor: 0.05 }, percentual]),
    {
      descontos: 0.16,
      valorComDescontos: 2.14,
    },
  );
});

test('rejeita cupom inativo e mantém compatibilidade com cupons legados', () => {
  assert.deepEqual(validarCupons([{ ...cupom, ativo: false }], [item]), [
    'O cupom PDA15 está inativo.',
  ]);
  assert.deepEqual(validarCupons([cupom], [item]), []);
});

test('aceita subtotal decimal e rejeita valores de desconto inválidos', () => {
  assert.deepEqual(calcularDescontos('120.00', [cupom]), {
    descontos: 15,
    valorComDescontos: 105,
  });
  assert.throws(
    () => calcularDescontos(120, [{ ...cupom, valor: -1 }]),
    /cupom/,
  );
  assert.throws(
    () => calcularDescontos(120, [{ ...cupom, valor: 'abc' }]),
    /cupom/,
  );
  assert.throws(() => calcularDescontos(NaN, []), /Subtotal/);
  assert.deepEqual(
    validarCupons([{ ...cupom, tipo: 'percentual', valor: '100.01' }], [item]),
    ['O cupom PDA15 tem valor inválido.'],
  );
});

test('rejeita região inválida, inclusive quando o frete seria grátis', () => {
  assert.throws(() => calcularFrete(100, [], 'BA', 2), /Região/);
  assert.throws(() => calcularFrete(300, [], 'toString', 2), /Região/);
  assert.throws(() => calcularFrete(100, [], 'Nordeste', -1), /Unidades/);
  assert.equal(calcularFrete('299.99', [], 'Nordeste', 2), 28);
  assert.equal(calcularFrete('300.00', [], 'Nordeste', 2), 0);
});
