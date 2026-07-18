const { Sequelize } = require('sequelize');
const path = require('path');

// SQLite is used so the project runs immediately with zero external setup.
// To use Postgres/MySQL instead, swap this config for a `dialect: 'postgres'`
// Sequelize connection using env vars - the rest of the app doesn't change.
const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: path.join(__dirname, '..', 'database.sqlite'),
  logging: false,
});

module.exports = sequelize;
