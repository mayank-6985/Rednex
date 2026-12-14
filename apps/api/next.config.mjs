/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  output: 'standalone',
  serverExternalPackages: ['argon2', 'mongoose', 'pino'],
};

export default nextConfig;
