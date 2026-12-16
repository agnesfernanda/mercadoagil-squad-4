import { sequelize } from '../../src/config/db.js';

const testes = [
  {
    nome: 'Email duplicado',
    sql: `INSERT INTO usuarios (email, senha, papel)
          VALUES ('admin@mercadoagil.example', 'teste', 'admin')`,
    codigo: '23505',
  },
  {
    nome: 'Chave estrangeira inexistente',
    sql: `INSERT INTO clientes (usuario_id, nome, cpf, uf)
          VALUES (-1, 'Teste', '00000000099', 'SP')`,
    codigo: '23503',
  },
  {
    nome: 'Preco negativo',
    sql: `UPDATE produtos SET preco = -10`,
    codigo: '23514',
  },
  {
    nome: 'Estoque negativo',
    sql: `UPDATE produtos SET estoque = -5`,
    codigo: '23514',
  },
  {
    nome: 'Aliquota superior a 100%',
    sql: `UPDATE categorias SET aliquota = 150`,
    codigo: '23514',
  },
  {
    nome: 'Campo obrigatorio nulo',
    sql: `UPDATE usuarios SET email = NULL`,
    codigo: '23502',
  },
];

try {
  for (const teste of testes) {
    const transaction = await sequelize.transaction();

    try {
      await sequelize.query(teste.sql, { transaction });
      console.log('FALHOU:', teste.nome);
    } catch (erro) {
      const codigo = erro.original?.code;

      if (codigo === teste.codigo) {
        console.log('APROVADO:', teste.nome);
      } else {
        console.log('ERRO INESPERADO:', teste.nome, codigo);
      }
    } finally {
      await transaction.rollback();
    }
  }
} finally {
  await sequelize.close();
}