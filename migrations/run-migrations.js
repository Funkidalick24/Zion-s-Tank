// Idempotent migration runner. Existing databases are baselined once; later migrations run once.
const { sequelize } = require('../src/database/connection');
const fs = require('fs').promises;
const path = require('path');
const { QueryTypes } = require('sequelize');

async function runMigrations() {
  try {
    await sequelize.authenticate();
    const queryInterface = sequelize.getQueryInterface();
    let tables = await queryInterface.showAllTables();
    if (!tables.includes('SequelizeMeta')) {
      await queryInterface.createTable('SequelizeMeta', {
        name: { type: sequelize.Sequelize.STRING, allowNull: false, primaryKey: true }
      });
    }

    const directory = __dirname;
    const files = (await fs.readdir(directory))
      .filter(file => /^\d{3}-.*\.js$/.test(file))
      .sort();
    let applied = await sequelize.query('SELECT name FROM "SequelizeMeta"', { type: QueryTypes.SELECT });
    const appliedNames = new Set(applied.map(row => row.name));

    // This project previously used sequelize.sync() without migration tracking.
    // If its core schema already exists, mark the historical migrations as the baseline
    // rather than replaying CREATE TABLE statements against live data.
    if (appliedNames.size === 0) {
      tables = await queryInterface.showAllTables();
      const requiredLegacyTables = ['users', 'denominations', 'products', 'messages', 'user_verifications', 'conversations', 'events'];
      if (requiredLegacyTables.every(table => tables.includes(table))) {
        const legacy = files.filter(file => Number(file.slice(0, 3)) <= 14);
        if (legacy.length) {
          await queryInterface.bulkInsert('SequelizeMeta', legacy.map(name => ({ name })));
          legacy.forEach(name => appliedNames.add(name));
          console.log('Existing database detected; historical migrations recorded as baseline.');
        }
      }
    }

    for (const file of files) {
      if (appliedNames.has(file)) continue;
      const migration = require(path.join(directory, file));
      if (typeof migration.up !== 'function') continue;
      console.log('Running migration: ' + file);
      await migration.up(queryInterface, sequelize.Sequelize);
      await queryInterface.bulkInsert('SequelizeMeta', [{ name: file }]);
      console.log('Completed migration: ' + file);
    }
    console.log('Database migrations completed.');
  } catch (error) {
    console.error('Migration failed:', error);
    throw error;
  } finally {
    await sequelize.close();
  }
}

if (require.main === module) {
  runMigrations().catch(() => { process.exitCode = 1; });
}

module.exports = runMigrations;
