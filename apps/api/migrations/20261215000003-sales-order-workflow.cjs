module.exports = {
  async up(db) {
    await db.collection('orders').createIndexes([
      { key: { status: 1, orderDate: -1 }, name: 'orders_status_orderDate_desc_idx' },
      {
        key: { plant: 1, productType: 1, orderDate: -1 },
        name: 'orders_plant_productType_orderDate_idx',
      },
    ]);
  },

  async down(db) {
    await db.collection('orders').dropIndex('orders_status_orderDate_desc_idx');
    await db.collection('orders').dropIndex('orders_plant_productType_orderDate_idx');
  },
};
