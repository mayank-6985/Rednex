import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { connectToDatabase, disconnectDatabase } from '../src/db/connection';
import { runSeed } from '../src/db/seed';

const require = createRequire(import.meta.url);
const indexMigration = require('../migrations/20261214000001-create-indexes.cjs') as {
  up: (db: mongoose.mongo.Db) => Promise<void>;
};
const productSlaMigration =
  require('../migrations/20261215000002-product-master-and-order-sla.cjs') as {
    up: (db: mongoose.mongo.Db) => Promise<void>;
  };
const salesOrderMigration = require('../migrations/20261215000003-sales-order-workflow.cjs') as {
  up: (db: mongoose.mongo.Db) => Promise<void>;
};
const processFlowMigration = require('../migrations/20261218000004-per-order-process-flow.cjs') as {
  up: (db: mongoose.mongo.Db) => Promise<void>;
};

async function main() {
  const replSet = await MongoMemoryReplSet.create({
    binary: { version: '7.0.24' },
    replSet: { count: 1 },
  });

  const uri = replSet.getUri();
  const dbName = 'sanolet_e2e';
  const envVars: NodeJS.ProcessEnv = {
    ...process.env,
    MONGODB_URI: uri,
    MONGODB_DB_NAME: dbName,
    SESSION_SECRET: 'e2e-test-session-secret-minimum-32-characters',
    ALLOWED_WEB_ORIGINS: 'http://127.0.0.1:5174,http://localhost:5174',
    COOKIE_SECURE: 'false',
    NODE_ENV: 'production',
  };

  await connectToDatabase(uri, dbName);
  await indexMigration.up(mongoose.connection.db!);
  await productSlaMigration.up(mongoose.connection.db!);
  await salesOrderMigration.up(mongoose.connection.db!);
  await processFlowMigration.up(mongoose.connection.db!);
  await runSeed();
  await disconnectDatabase();

  const nextBin = path.resolve(
    import.meta.dirname,
    '..',
    'node_modules',
    'next',
    'dist',
    'bin',
    'next',
  );
  const child = spawn(process.execPath, [nextBin, 'start', '-p', '3002', '-H', '127.0.0.1'], {
    cwd: path.resolve(import.meta.dirname, '..'),
    env: envVars,
    stdio: 'inherit',
  });

  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    try {
      child.kill();
    } catch {
      // Ignore if already exited
    }
    void replSet.stop({ doCleanup: true, force: true }).finally(() => process.exit(0));
  };

  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => {
    if (String(chunk).includes('STOP')) shutdown();
  });
  process.stdin.on('end', shutdown);
  process.stdin.resume();

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  child.on('exit', (code) => {
    if (shuttingDown) return;
    void replSet.stop({ doCleanup: true, force: true }).finally(() => process.exit(code ?? 0));
  });
}

main().catch((err) => {
  console.error('Failed to start E2E API server:', err);
  process.exit(1);
});
