
'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('produtos', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      vendedor_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'vendedores',
          key: 'id',
        },
      },
      categoria_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'categorias',
          key: 'id',
        },
      },
      nome: {
        type: Sequelize.STRING(150),
        allowNull: false,
      },
      preco: {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: false,
      },
      estoque: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      ativo: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
    });

    await queryInterface.addConstraint('produtos', {
      fields: ['preco'],
      type: 'check',
      name: 'check_produtos_preco',
      where: {
        preco: {
          [Sequelize.Op.gt]: 0,
        },
      },
    });

    await queryInterface.addConstraint('produtos', {
      fields: ['estoque'],
      type: 'check',
      name: 'check_produtos_estoque',
      where: {
        estoque: {
          [Sequelize.Op.gte]: 0,
        },
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('produtos');
  },
};
