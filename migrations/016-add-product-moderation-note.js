module.exports = {
  up: async (queryInterface, Sequelize) => {
    const columns = await queryInterface.describeTable('products');
    if (!columns.moderation_note) await queryInterface.addColumn('products', 'moderation_note', { type: Sequelize.TEXT, allowNull: true });
  },
  down: async (queryInterface) => {
    const columns = await queryInterface.describeTable('products');
    if (columns.moderation_note) await queryInterface.removeColumn('products', 'moderation_note');
  }
};