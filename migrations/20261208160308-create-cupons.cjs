
'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('cupons', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      codigo: {
        type: Sequelize.STRING(50),
        allowNull: false,
        unique: true,
      },
      tipo: {
        type: Sequelize.ENUM('percentual', 'fixo', 'frete'),
        allowNull: false,
      },
      valor: {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: false,
      },
      validade: {
        type: Sequelize.DATEONLY,
        allowNull: false,
      },
      valor_minimo: {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: false,
        defaultValue: 0,
      },
      cumulativo: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      ativo: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
    });

    const campos = ['valor', 'valor_minimo'];

    for (const campo of campos) {
      await queryInterface.addConstraint('cupons', {
        fields: [campo],
        type: 'check',
        name: `check_cupons_${campo}`,
        where: {
          [campo]: {
            [Sequelize.Op.gte]: 0,
          },
        },
      });
    }
  },

  async down(queryInterface) {
    await queryInterface.dropTable('cupons');
    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_cupons_tipo";'
    );
  },
};
