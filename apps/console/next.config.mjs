/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@conductor/trace-store', '@conductor/agent-runtime'],
}

export default nextConfig
