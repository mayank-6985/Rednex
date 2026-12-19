module.exports = {
  async up(db) {
    await db.collection('orders').createIndexes([
      {
        key: { status: 1, activeStageKeys: 1 },
        name: 'orders_status_activeStageKeys_idx',
      },
      {
        key: { 'processFlow.stageKey': 1 },
        name: 'orders_processFlow_stageKey_idx',
      },
    ]);
  },

  async down(db) {
    await db.collection('orders').dropIndex('orders_status_activeStageKeys_idx');
    await db.collection('orders').dropIndex('orders_processFlow_stageKey_idx');
  },
};
