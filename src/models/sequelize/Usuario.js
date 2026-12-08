import { DataTypes } from 'sequelize';
import { sequelize } from '../../config/db.js';

export const Usuario = sequelize.define(
  'Usuario',
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
    },
    senha: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    papel: {
      type: DataTypes.ENUM('cliente', 'vendedor', 'admin'),
      allowNull: false,
    },
  },
  {
    tableName: 'usuarios',
    timestamps: false,
    defaultScope: {
      attributes: {
        exclude: ['senha'],
      },
    },
  }
);