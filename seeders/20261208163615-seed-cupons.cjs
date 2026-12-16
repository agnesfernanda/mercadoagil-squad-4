'use strict';

module.exports = {
  async up(queryInterface) {
    const dataValidade = new Date();
    dataValidade.setFullYear(dataValidade.getFullYear() + 1);

    const validade = dataValidade.toISOString().slice(0, 10);

    await queryInterface.bulkInsert('cupons', [
      {
        codigo: 'DESCONTO10',
        tipo: 'percentual',
        valor: 10.00,
        validade: validade,
        valor_minimo: 100.00,
        cumulativo: false,
        ativo: true,
      },
      {
        codigo: 'MENOS20',
        tipo: 'fixo',
        valor: 20.00,
        validade: validade,
        valor_minimo: 150.00,
        cumulativo: false,
        ativo: true,
      },
      {
        codigo: 'FRETEGRATIS',
        tipo: 'frete',
        valor: 0.00,
        validade: validade,
        valor_minimo: 80.00,
        cumulativo: true,
        ativo: true,
      },
    ]);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete('cupons', {
      codigo: {
        [Sequelize.Op.in]: [
          'DESCONTO10',
          'MENOS20',
          'FRETEGRATIS',
        ],
      },
    });
  },
};