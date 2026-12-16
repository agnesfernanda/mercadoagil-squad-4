import { DataTypes } from 'sequelize';
import { sequelize } from '../../config/db.js';

export const PedidoCupom = sequelize.define(
  'PedidoCupom',
  {
    pedido_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      allowNull: false,
      references: {
        model: 'pedidos',
        key: 'id',
      },
    },
    cupom_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      allowNull: false,
      references: {
        model: 'cupons',
        key: 'id',
      },
      onDelete: 'RESTRICT',
    },
  },
  {
    tableName: 'pedidos_cupons',
    timestamps: false,
  }
);