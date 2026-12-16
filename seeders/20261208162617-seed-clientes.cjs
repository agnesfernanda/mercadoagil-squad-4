'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const usuarios = await queryInterface.sequelize.query(
      "SELECT id, email FROM usuarios WHERE papel = 'cliente'",
      {
        type: Sequelize.QueryTypes.SELECT,
      }
    );

    const buscarId = (email) => {
      return usuarios.find(usuario => usuario.email === email).id;
    };

    await queryInterface.bulkInsert('clientes', [
      {
        usuario_id: buscarId('cliente1@mercadoagil.example'),
        nome: 'Ana Silva',
        cpf: '00000000001',
        uf: 'SP',
      },
      {
        usuario_id: buscarId('cliente2@mercadoagil.example'),
        nome: 'Mariana Santos',
        cpf: '00000000002',
        uf: 'MG',
      },
      {
        usuario_id: buscarId('cliente3@mercadoagil.example'),
        nome: 'Pedro Oliveira',
        cpf: '00000000003',
        uf: 'BA',
      },
    ]);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete('clientes', {
      cpf: {
        [Sequelize.Op.in]: [
          '00000000001',
          '00000000002',
          '00000000003',
        ],
      },
    });
  },
};