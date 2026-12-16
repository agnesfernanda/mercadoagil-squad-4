
'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('pedidos', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      cliente_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'clientes',
          key: 'id',
        },
      },
      status: {
        type: Sequelize.ENUM('aberto', 'confirmado', 'cancelado'),
        allowNull: false,
        defaultValue: 'aberto',
      },
      subtotal: {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: false,
        defaultValue: 0,
      },
      desconto: {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: false,
        defaultValue: 0,
      },
      frete: {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: false,
        defaultValue: 0,
      },
      tributos: {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: false,
        defaultValue: 0,
      },
      total: {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: false,
        defaultValue: 0,
      },
      data_criacao: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });

    const campos = [
      'subtotal',
      'desconto',
      'frete',
      'tributos',
      'total',
    ];

    for (const campo of campos) {
      await queryInterface.addConstraint('pedidos', {
        fields: [campo],
        type: 'check',
        name: `check_pedidos_${campo}`,
        where: {
          [campo]: {
            [Sequelize.Op.gte]: 0,
          },
        },
      });
    }
  },

  async down(queryInterface) {
    await queryInterface.dropTable('pedidos');
    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_pedidos_status";'
    );
  },
};
