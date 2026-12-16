
'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('itens_pedido', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      pedido_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'pedidos',
          key: 'id',
        },
      },
      produto_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'produtos',
          key: 'id',
        },
        onDelete: 'RESTRICT',
      },
      quantidade: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
      preco_unitario: {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: false,
      },
      aliquota_aplicada: {
        type: Sequelize.DECIMAL(5, 2),
        allowNull: false,
      },
      comissao_aplicada: {
        type: Sequelize.DECIMAL(5, 2),
        allowNull: false,
      },
    });

    await queryInterface.addConstraint('itens_pedido', {
      fields: ['pedido_id', 'produto_id'],
      type: 'unique',
      name: 'unique_itens_pedido_produto',
    });

    await queryInterface.addConstraint('itens_pedido', {
      fields: ['quantidade'],
      type: 'check',
      name: 'check_itens_pedido_quantidade',
      where: {
        quantidade: {
          [Sequelize.Op.gt]: 0,
        },
      },
    });

    await queryInterface.addConstraint('itens_pedido', {
      fields: ['preco_unitario'],
      type: 'check',
      name: 'check_itens_pedido_preco',
      where: {
        preco_unitario: {
          [Sequelize.Op.gt]: 0,
        },
      },
    });

    const campos = [
      'aliquota_aplicada',
      'comissao_aplicada',
    ];

    for (const campo of campos) {
      await queryInterface.addConstraint('itens_pedido', {
        fields: [campo],
        type: 'check',
        name: `check_itens_pedido_${campo}`,
        where: {
          [campo]: {
            [Sequelize.Op.between]: [0, 100],
          },
        },
      });
    }
  },

  async down(queryInterface) {
    await queryInterface.dropTable('itens_pedido');
  },
};
