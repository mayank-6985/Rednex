/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  output: process.env.NEXT_OUTPUT_STANDALONE === 'true' ? 'standalone' : undefined,
  serverExternalPackages: ['argon2', 'mongoose', 'pino'],
};

export default nextConfig;
