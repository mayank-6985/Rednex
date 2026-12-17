import mongoose from 'mongoose';
import { getEnv } from '@/config/env';

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

const globalForMongoose = globalThis as typeof globalThis & {
  __sanoletMongoose?: MongooseCache;
};

const cache: MongooseCache = globalForMongoose.__sanoletMongoose ?? {
  conn: null,
  promise: null,
};
globalForMongoose.__sanoletMongoose = cache;

export async function connectToDatabase(
  uriOverride?: string,
  dbNameOverride?: string,
): Promise<typeof mongoose> {
  if (cache.conn && mongoose.connection.readyState === mongoose.ConnectionStates.connected) {
    return cache.conn;
  }

  const env = uriOverride ? null : getEnv();
  const uri = uriOverride ?? env!.mongodbUri;
  const dbName = dbNameOverride ?? env?.mongodbDbName ?? 'sanolet';
  const isProd = (env?.nodeEnv ?? process.env.NODE_ENV) === 'production';

  if (!cache.promise) {
    cache.promise = mongoose.connect(uri, {
      dbName,
      autoIndex: !isProd,
      bufferCommands: false,
    });
  }

  cache.conn = await cache.promise;
  return cache.conn;
}

export async function disconnectDatabase(): Promise<void> {
  cache.conn = null;
  cache.promise = null;
  if (mongoose.connection.readyState !== mongoose.ConnectionStates.disconnected) {
    await mongoose.disconnect();
  }
}
