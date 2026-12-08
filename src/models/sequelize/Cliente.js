import { DataTypes } from 'sequelize';
import { sequelize } from '../../config/db.js';

export const Cliente = sequelize.define(
  'Cliente',
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
      allowNull: false,
    },
    usuario_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      unique: true,
      references: {
        model: 'usuarios',
        key: 'id',
      },
    },
    nome: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    cpf: {
      type: DataTypes.STRING(11),
      allowNull: false,
      unique: true,
    },
    uf: {
      type: DataTypes.CHAR(2),
      allowNull: false,
    },
  },
  {
    tableName: 'clientes',
    timestamps: false,
    defaultScope: {
      attributes: {
        exclude: ['cpf'],
      },
    },
  }
);