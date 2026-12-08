'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const usuarios = await queryInterface.sequelize.query(
      "SELECT id, email FROM usuarios WHERE papel = 'vendedor'",
      {
        type: Sequelize.QueryTypes.SELECT,
      }
    );

    const buscarId = (email) => {
      return usuarios.find(usuario => usuario.email === email).id;
    };

    await queryInterface.bulkInsert('vendedores', [
      {
        usuario_id: buscarId('vendedor1@mercadoagil.example'),
        nome_loja: 'Tech Store',
        cnpj: '00000000000001',
      },
      {
        usuario_id: buscarId('vendedor2@mercadoagil.example'),
        nome_loja: 'Casa & Conforto',
        cnpj: '00000000000002',
      },
      {
        usuario_id: buscarId('vendedor3@mercadoagil.example'),
        nome_loja: 'Moda Express',
        cnpj: '00000000000003',
      },
    ]);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete('vendedores', {
      cnpj: {
        [Sequelize.Op.in]: [
          '00000000000001',
          '00000000000002',
          '00000000000003',
        ],
      },
    });
  },
};