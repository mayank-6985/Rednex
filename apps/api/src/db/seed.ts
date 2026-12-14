import { connectToDatabase, disconnectDatabase } from './connection';
import { hashPassword } from '../lib/crypto';
import { OrderModel } from '../repositories/order.repository';
import { RoleModel } from '../repositories/role.repository';
import { StageDefinitionModel } from '../repositories/stage.repository';
import { UserModel } from '../repositories/user.repository';
import { SEED_ORDERS, SEED_ROLES, SEED_STAGES, SEED_USERS } from './seedData';

export async function runSeed(): Promise<void> {
  const roleIdByKey = new Map<string, string>();
  for (const role of SEED_ROLES) {
    const doc = await RoleModel.findOneAndUpdate(
      { key: role.key },
      { $setOnInsert: role },
      { upsert: true, new: true },
    );
    roleIdByKey.set(role.key, doc._id.toHexString());
  }

  for (const stage of SEED_STAGES) {
    await StageDefinitionModel.findOneAndUpdate(
      { key: stage.key },
      { $setOnInsert: stage },
      { upsert: true },
    );
  }

  for (const user of SEED_USERS) {
    const existing = await UserModel.findOne({ email: user.email });
    if (!existing) {
      const roleId = roleIdByKey.get(user.roleKey);
      if (!roleId) continue;
      const passwordHash = await hashPassword(user.password);
      await UserModel.create({
        name: user.name,
        email: user.email,
        passwordHash,
        roleId,
        plantScope: user.plantScope,
        status: user.status,
        mustChangePassword: user.mustChangePassword,
      });
    }
  }

  for (const order of SEED_ORDERS) {
    await OrderModel.findOneAndUpdate(
      { orderNo: order.orderNo },
      { $setOnInsert: order },
      { upsert: true },
    );
  }
}

const isDirectRun =
  typeof process !== 'undefined' && process.argv[1]?.replace(/\\/g, '/').endsWith('src/db/seed.ts');

if (isDirectRun) {
  connectToDatabase()
    .then(() => runSeed())
    .then(() => {
      console.log('Seed completed cleanly.');
      return disconnectDatabase();
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
