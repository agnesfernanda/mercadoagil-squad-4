import { ErroHttp } from '../middlewares/erros.js';
import {
  aplicarCupomSchema,
  criarPedidoSchema,
} from '../schemas/criarPedidoSchema.js';
import { pedidoIdSchema } from '../schemas/itemPedidoSchema.js';

function usuarioCliente(req) {
  const usuario = req.usuario;
  if (
    !Number.isInteger(usuario?.id) ||
    usuario.id < 1 ||
    usuario.id > 2147483647
  ) {
    throw new ErroHttp(401, 'Autenticação necessária.');
  }
  if (usuario.papel !== 'cliente') {
    throw new ErroHttp(403, 'Operação permitida apenas para clientes.');
  }
  return usuario.id;
}

async function contextoPedido(req, usuarioId) {
  const resultado = pedidoIdSchema.safeParse(req.params);
  if (!resultado.success || resultado.data.pedidoId > 2147483647) {
    throw new ErroHttp(400, 'Identificador de pedido inválido.');
  }
  const servico = await import('../services/pedidoTransacaoService.js');
  const cliente = await servico.buscarClienteAutenticado(usuarioId);
  return { servico, cliente, pedidoId: resultado.data.pedidoId };
}

export async function criarPedido(req, res) {
  const usuarioId = usuarioCliente(req);
  const resultado = criarPedidoSchema.safeParse(req.body);
  if (!resultado.success) {
    throw new ErroHttp(
      400,
      'Informe itens válidos e até dois códigos de cupom.',
    );
  }
  const servico = await import('../services/pedidoTransacaoService.js');
  const cliente = await servico.buscarClienteAutenticado(usuarioId);
  const pedido = await servico.criarPedido(cliente, resultado.data);
  return res.status(201).json(pedido);
}

export async function confirmarPedido(req, res) {
  const { servico, cliente, pedidoId } = await contextoPedido(
    req,
    usuarioCliente(req),
  );
  const pedido = await servico.confirmarPedido(
    pedidoId,
    cliente.id,
    servico.regiaoDoCliente(cliente),
  );
  return res.status(200).json(pedido);
}

export async function aplicarCupom(req, res) {
  const usuarioId = usuarioCliente(req);
  const resultado = aplicarCupomSchema.safeParse(req.body);
  if (!resultado.success) {
    throw new ErroHttp(400, 'Informe um código de cupom válido.');
  }
  const { servico, cliente, pedidoId } = await contextoPedido(req, usuarioId);
  const pedido = await servico.aplicarCupom(
    pedidoId,
    cliente,
    resultado.data.codigo,
  );
  return res.status(200).json(pedido);
}

export async function cancelarPedido(req, res) {
  const { servico, cliente, pedidoId } = await contextoPedido(
    req,
    usuarioCliente(req),
  );
  const pedido = await servico.cancelarPedido(pedidoId, cliente.id);
  return res.status(200).json(pedido);
}

export function listarPedidos(_req, res) {
  return res.status(501).json({
    erros: ['Listagem de pedidos ainda não implementada.'],
  });
}
