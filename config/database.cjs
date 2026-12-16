
const usandoPGlite = process.env.DB_LOCAL === 'pglite';

const config = {
  use_env_variable: 'DATABASE_URL',
  dialect: 'postgres',
  logging: false,
  seederStorage: 'sequelize',
  pool: { max: usandoPGlite ? 1 : 5 },
  dialectOptions: usandoPGlite ? { ssl: false } : {},
};

module.exports = { development: config, production: config };
