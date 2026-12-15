module.exports = {
  async up(db) {
    await db.collection('orders').createIndexes([
      {
        key: { status: 1, plant: 1, stageStartedAt: 1 },
        name: 'orders_status_plant_stageStartedAt_idx',
      },
    ]);

    await db.collection('packing_masters').createIndexes([
      { key: { idNo: 1 }, unique: true, name: 'packing_idNo_unique' },
      { key: { packingType: 1 }, name: 'packing_type_idx' },
    ]);

    await db
      .collection('tablet_shape_masters')
      .createIndexes([{ key: { idNo: 1 }, unique: true, name: 'shape_idNo_unique' }]);

    await db.collection('manufacturer_masters').createIndexes([
      { key: { name: 1 }, unique: true, name: 'mfg_name_unique' },
      { key: { licenceNo: 1 }, name: 'mfg_licenceNo_idx' },
    ]);

    await db.collection('products').createIndexes([
      { key: { plant: 1, productType: 1, status: 1 }, name: 'products_plant_type_status_idx' },
      { key: { status: 1, createdAt: -1 }, name: 'products_status_createdAt_idx' },
      { key: { market: 1, status: 1 }, name: 'products_market_status_idx' },
      { key: { genericName: 1 }, name: 'products_genericName_idx' },
      { key: { brandName: 1 }, name: 'products_brandName_idx' },
    ]);
  },

  async down(db) {
    for (const name of [
      'packing_masters',
      'tablet_shape_masters',
      'manufacturer_masters',
      'products',
    ]) {
      await db.collection(name).dropIndexes();
    }
    await db.collection('orders').dropIndex('orders_status_plant_stageStartedAt_idx');
  },
};
