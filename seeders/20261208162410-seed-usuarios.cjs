'use strict';

const bcrypt = require('bcrypt');

module.exports = {
  async up(queryInterface) {
  if (process.env.NODE_ENV === 'production' ||
      process.env.DB_LOCAL !== 'pglite') {
    throw new Error('Seeder de usuarios permitido apenas no ambiente local PGlite');
  }

  const senhaHash = await bcrypt.hash('MercadoAgil@123', 10);

    await queryInterface.bulkInsert('usuarios', [
      {
        email: 'admin@mercadoagil.example',
        senha: senhaHash,
        papel: 'admin',
      },
      {
        email: 'cliente1@mercadoagil.example',
        senha: senhaHash,
        papel: 'cliente',
      },
      {
        email: 'cliente2@mercadoagil.example',
        senha: senhaHash,
        papel: 'cliente',
      },
      {
        email: 'cliente3@mercadoagil.example',
        senha: senhaHash,
        papel: 'cliente',
      },
      {
        email: 'vendedor1@mercadoagil.example',
        senha: senhaHash,
        papel: 'vendedor',
      },
      {
        email: 'vendedor2@mercadoagil.example',
        senha: senhaHash,
        papel: 'vendedor',
      },
      {
        email: 'vendedor3@mercadoagil.example',
        senha: senhaHash,
        papel: 'vendedor',
      },
    ]);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete('usuarios', {
      email: {
        [Sequelize.Op.in]: [
          'admin@mercadoagil.example',
          'cliente1@mercadoagil.example',
          'cliente2@mercadoagil.example',
          'cliente3@mercadoagil.example',
          'vendedor1@mercadoagil.example',
          'vendedor2@mercadoagil.example',
          'vendedor3@mercadoagil.example',
        ],
      },
    });
  },
};