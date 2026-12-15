module.exports = {
  async up(db) {
    await db.collection('roles').createIndexes([
      { key: { key: 1 }, unique: true, name: 'roles_key_unique' },
      { key: { name: 1 }, unique: true, name: 'roles_name_unique' },
      { key: { isSystem: 1 }, name: 'roles_isSystem_idx' },
    ]);

    await db.collection('users').createIndexes([
      { key: { email: 1 }, unique: true, name: 'users_email_unique' },
      { key: { roleId: 1, status: 1 }, name: 'users_role_status_idx' },
      { key: { status: 1, createdAt: -1 }, name: 'users_status_createdAt_idx' },
      { key: { status: 1, name: 1 }, name: 'users_status_name_idx' },
    ]);

    await db.collection('sessions').createIndexes([
      { key: { tokenHash: 1 }, unique: true, name: 'sessions_tokenHash_unique' },
      { key: { expiresAt: 1 }, expireAfterSeconds: 0, name: 'sessions_expiresAt_ttl' },
      { key: { userId: 1 }, name: 'sessions_userId_idx' },
    ]);

    await db.collection('audit_logs').createIndexes([
      { key: { timestamp: -1 }, name: 'audit_timestamp_desc_idx' },
      { key: { targetResource: 1, targetId: 1, timestamp: -1 }, name: 'audit_target_idx' },
      { key: { actorId: 1, timestamp: -1 }, name: 'audit_actor_idx' },
    ]);

    await db.collection('stage_definitions').createIndexes([
      { key: { key: 1 }, unique: true, name: 'stages_key_unique' },
      { key: { displayOrder: 1 }, unique: true, name: 'stages_displayOrder_unique' },
      { key: { isActive: 1, displayOrder: 1 }, name: 'stages_active_order_idx' },
    ]);

    await db.collection('orders').createIndexes([
      { key: { orderNo: 1 }, unique: true, name: 'orders_orderNo_unique' },
      { key: { plant: 1, status: 1, stageKey: 1 }, name: 'orders_plant_status_stage_idx' },
      { key: { status: 1, stageKey: 1 }, name: 'orders_status_stage_idx' },
      { key: { orderDate: -1 }, name: 'orders_orderDate_desc_idx' },
    ]);
  },

  async down(db) {
    for (const name of [
      'roles',
      'users',
      'sessions',
      'audit_logs',
      'stage_definitions',
      'orders',
    ]) {
      await db.collection(name).dropIndexes();
    }
  },
};
