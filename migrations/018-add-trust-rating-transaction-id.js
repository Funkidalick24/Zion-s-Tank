'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const columns = await queryInterface.describeTable('trust_ratings');
    if (!columns.transaction_id) {
      await queryInterface.addColumn('trust_ratings', 'transaction_id', {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'transactions', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      });
    }

    const indexes = await queryInterface.showIndex('trust_ratings');
    const indexName = 'trust_ratings_rater_transaction_unique';
    if (!indexes.some(index => index.name === indexName)) {
      await queryInterface.addIndex('trust_ratings', ['rater_id', 'transaction_id'], {
        name: indexName,
        unique: true
      });
    }
  },

  async down(queryInterface) {
    const indexes = await queryInterface.showIndex('trust_ratings');
    const indexName = 'trust_ratings_rater_transaction_unique';
    if (indexes.some(index => index.name === indexName)) {
      await queryInterface.removeIndex('trust_ratings', indexName);
    }

    const columns = await queryInterface.describeTable('trust_ratings');
    if (columns.transaction_id) {
      await queryInterface.removeColumn('trust_ratings', 'transaction_id');
    }
  }
};
