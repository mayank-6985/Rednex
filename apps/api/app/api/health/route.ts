import mongoose from 'mongoose';
import { getEnv } from '@/config/env';
import { connectToDatabase } from '@/db/connection';
import { buildSecurityHeaders, jsonOk } from '@/middleware/security';
import { createPreflightHandler } from '@/middleware/withAuth';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export async function GET(request: Request) {
  const env = getEnv();
  const headers = buildSecurityHeaders(
    request.headers.get('origin'),
    env.allowedWebOrigins,
    env.nodeEnv === 'production',
  );
  let mongoState = 'disconnected';
  try {
    await connectToDatabase();
    mongoState =
      mongoose.connection.readyState === mongoose.ConnectionStates.connected
        ? 'connected'
        : 'connecting';
  } catch {
    mongoState = 'error';
  }
  return jsonOk(
    {
      status: mongoState === 'connected' ? 'ok' : 'degraded',
      mongo: mongoState,
      timestamp: new Date().toISOString(),
    },
    { status: mongoState === 'connected' ? 200 : 503, headers },
  );
}
