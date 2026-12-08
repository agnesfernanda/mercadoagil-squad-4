'use strict';

module.exports = {
  async up(queryInterface) {
    await queryInterface.bulkInsert('categorias', [
      {
        nome: 'Eletronicos',
        aliquota: 12.00,
        comissao: 8.00,
      },
      {
        nome: 'Casa e Decoracao',
        aliquota: 10.00,
        comissao: 15.00,
      },
      {
        nome: 'Moda',
        aliquota: 8.00,
        comissao: 10.00,
      },
    ]);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete('categorias', {
      nome: {
        [Sequelize.Op.in]: [
          'Eletronicos',
          'Casa e Decoracao',
          'Moda',
        ],
      },
    });
  },
};