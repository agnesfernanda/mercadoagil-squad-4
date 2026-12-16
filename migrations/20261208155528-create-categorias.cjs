
'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('categorias', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      nome: {
        type: Sequelize.STRING(100),
        allowNull: false,
        unique: true,
      },
      aliquota: {
        type: Sequelize.DECIMAL(5, 2),
        allowNull: false,
      },
      comissao: {
        type: Sequelize.DECIMAL(5, 2),
        allowNull: false,
      },
    });

    await queryInterface.addConstraint('categorias', {
      fields: ['aliquota'],
      type: 'check',
      name: 'check_categorias_aliquota',
      where: {
        aliquota: {
          [Sequelize.Op.between]: [0, 100],
        },
      },
    });

    await queryInterface.addConstraint('categorias', {
      fields: ['comissao'],
      type: 'check',
      name: 'check_categorias_comissao',
      where: {
        comissao: {
          [Sequelize.Op.between]: [0, 100],
        },
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('categorias');
  },
};
