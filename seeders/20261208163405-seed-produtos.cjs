'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const vendedores = await queryInterface.sequelize.query(
      'SELECT id, cnpj FROM vendedores',
      {
        type: Sequelize.QueryTypes.SELECT,
      }
    );

    const categorias = await queryInterface.sequelize.query(
      'SELECT id, nome FROM categorias',
      {
        type: Sequelize.QueryTypes.SELECT,
      }
    );

    const buscarVendedor = (cnpj) => {
      return vendedores.find(vendedor => vendedor.cnpj === cnpj).id;
    };

    const buscarCategoria = (nome) => {
      return categorias.find(categoria => categoria.nome === nome).id;
    };

    await queryInterface.bulkInsert('produtos', [
      {
        vendedor_id: buscarVendedor('00000000000001'),
        categoria_id: buscarCategoria('Eletronicos'),
        nome: 'Mouse Gamer',
        preco: 120.00,
        estoque: 30,
        ativo: true,
      },
      {
        vendedor_id: buscarVendedor('00000000000001'),
        categoria_id: buscarCategoria('Eletronicos'),
        nome: 'Teclado Mecanico',
        preco: 250.00,
        estoque: 20,
        ativo: true,
      },
      {
        vendedor_id: buscarVendedor('00000000000001'),
        categoria_id: buscarCategoria('Eletronicos'),
        nome: 'Fone Bluetooth',
        preco: 150.00,
        estoque: 25,
        ativo: true,
      },
      {
        vendedor_id: buscarVendedor('00000000000002'),
        categoria_id: buscarCategoria('Casa e Decoracao'),
        nome: 'Luminaria de Mesa',
        preco: 80.00,
        estoque: 15,
        ativo: true,
      },
      {
        vendedor_id: buscarVendedor('00000000000002'),
        categoria_id: buscarCategoria('Casa e Decoracao'),
        nome: 'Almofada Decorativa',
        preco: 45.00,
        estoque: 40,
        ativo: true,
      },
      {
        vendedor_id: buscarVendedor('00000000000002'),
        categoria_id: buscarCategoria('Casa e Decoracao'),
        nome: 'Kit de Organizadores',
        preco: 65.00,
        estoque: 20,
        ativo: true,
      },
      {
        vendedor_id: buscarVendedor('00000000000003'),
        categoria_id: buscarCategoria('Moda'),
        nome: 'Camiseta Basica',
        preco: 59.90,
        estoque: 50,
        ativo: true,
      },
      {
        vendedor_id: buscarVendedor('00000000000003'),
        categoria_id: buscarCategoria('Moda'),
        nome: 'Calca Jeans',
        preco: 129.90,
        estoque: 35,
        ativo: true,
      },
    ]);
  },

  async down(queryInterface, Sequelize) {
    const vendedores = await queryInterface.sequelize.query(
      'SELECT id, cnpj FROM vendedores',
      {
        type: Sequelize.QueryTypes.SELECT,
      }
    );

    const buscarVendedor = (cnpj) => {
      return vendedores.find(vendedor => vendedor.cnpj === cnpj).id;
    };

    await queryInterface.bulkDelete('produtos', {
      [Sequelize.Op.or]: [
        {
          vendedor_id: buscarVendedor('00000000000001'),
          nome: {
            [Sequelize.Op.in]: [
              'Mouse Gamer',
              'Teclado Mecanico',
              'Fone Bluetooth',
            ],
          },
        },
        {
          vendedor_id: buscarVendedor('00000000000002'),
          nome: {
            [Sequelize.Op.in]: [
              'Luminaria de Mesa',
              'Almofada Decorativa',
              'Kit de Organizadores',
            ],
          },
        },
        {
          vendedor_id: buscarVendedor('00000000000003'),
          nome: {
            [Sequelize.Op.in]: [
              'Camiseta Basica',
              'Calca Jeans',
            ],
          },
        },
      ],
    });
  },
};