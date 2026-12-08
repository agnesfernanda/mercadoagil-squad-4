import { Usuario } from './Usuario.js';
import { Cliente } from './Cliente.js';
import { Vendedor } from './Vendedor.js';
import { Categoria } from './Categoria.js';
import { Produto } from './Produto.js';
import { Pedido } from './Pedido.js';
import { ItemPedido } from './ItemPedido.js';
import { Cupom } from './Cupom.js';
import { PedidoCupom } from './PedidoCupom.js';

Usuario.hasOne(Cliente, {
  foreignKey: 'usuario_id',
  as: 'cliente',
});

Cliente.belongsTo(Usuario, {
  foreignKey: 'usuario_id',
  as: 'usuario',
});

Usuario.hasOne(Vendedor, {
  foreignKey: 'usuario_id',
  as: 'vendedor',
});

Vendedor.belongsTo(Usuario, {
  foreignKey: 'usuario_id',
  as: 'usuario',
});

Vendedor.hasMany(Produto, {
  foreignKey: 'vendedor_id',
  as: 'produtos',
});

Produto.belongsTo(Vendedor, {
  foreignKey: 'vendedor_id',
  as: 'vendedor',
});

Categoria.hasMany(Produto, {
  foreignKey: 'categoria_id',
  as: 'produtos',
});

Produto.belongsTo(Categoria, {
  foreignKey: 'categoria_id',
  as: 'categoria',
});

Cliente.hasMany(Pedido, {
  foreignKey: 'cliente_id',
  as: 'pedidos',
});

Pedido.belongsTo(Cliente, {
  foreignKey: 'cliente_id',
  as: 'cliente',
});

Pedido.hasMany(ItemPedido, {
  foreignKey: 'pedido_id',
  as: 'itens',
});

ItemPedido.belongsTo(Pedido, {
  foreignKey: 'pedido_id',
  as: 'pedido',
});

Produto.hasMany(ItemPedido, {
  foreignKey: 'produto_id',
  as: 'itens',
  onDelete: 'RESTRICT',
});

ItemPedido.belongsTo(Produto, {
  foreignKey: 'produto_id',
  as: 'produto',
  onDelete: 'RESTRICT',
});

Pedido.belongsToMany(Produto, {
  through: ItemPedido,
  foreignKey: 'pedido_id',
  otherKey: 'produto_id',
  as: 'produtos',
});

Produto.belongsToMany(Pedido, {
  through: ItemPedido,
  foreignKey: 'produto_id',
  otherKey: 'pedido_id',
  as: 'pedidos',
  onDelete: 'RESTRICT',
});

Pedido.hasMany(PedidoCupom, {
  foreignKey: 'pedido_id',
  as: 'pedidosCupons',
});

PedidoCupom.belongsTo(Pedido, {
  foreignKey: 'pedido_id',
  as: 'pedido',
});

Cupom.hasMany(PedidoCupom, {
  foreignKey: 'cupom_id',
  as: 'pedidosCupons',
  onDelete: 'RESTRICT',
});

PedidoCupom.belongsTo(Cupom, {
  foreignKey: 'cupom_id',
  as: 'cupom',
  onDelete: 'RESTRICT',
});

Pedido.belongsToMany(Cupom, {
  through: PedidoCupom,
  foreignKey: 'pedido_id',
  otherKey: 'cupom_id',
  as: 'cupons',
});

Cupom.belongsToMany(Pedido, {
  through: PedidoCupom,
  foreignKey: 'cupom_id',
  otherKey: 'pedido_id',
  as: 'pedidos',
  onDelete: 'RESTRICT',
});

export {
  Usuario,
  Cliente,
  Vendedor,
  Categoria,
  Produto,
  Pedido,
  ItemPedido,
  Cupom,
  PedidoCupom,
};