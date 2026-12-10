import { z } from 'zod';
import { LIMITE_CUPONS_POR_PEDIDO } from '../config/regras.js';

const inteiroPositivo = z.number().int().positive().max(2147483647);
const codigoCupom = z.string().trim().min(1).max(50);

export const aplicarCupomSchema = z.strictObject({ codigo: codigoCupom });

export const criarPedidoSchema = z.strictObject({
  itens: z
    .array(
      z.strictObject({
        produtoId: inteiroPositivo,
        quantidade: inteiroPositivo,
      }),
    )
    .min(1)
    .refine(
      (itens) =>
        new Set(itens.map(({ produtoId }) => produtoId)).size === itens.length,
      'Cada produto deve aparecer uma única vez.',
    ),
  cupons: z.array(codigoCupom).max(LIMITE_CUPONS_POR_PEDIDO).default([]),
});
