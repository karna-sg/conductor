/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Workspace packages ship TS source — Next must transpile.
  transpilePackages: [
    '@conductor/scheduler',
    '@conductor/workflow-schema',
    '@conductor/agent-runtime',
    '@conductor/trace-store',
  ],
  experimental: {
    // Belt-and-braces — even though the scheduler barrel no longer re-exports
    // worker code, externalize Temporal native packages so any future
    // accidental import doesn't break the bundle.
    serverComponentsExternalPackages: [
      '@temporalio/worker',
      '@temporalio/core-bridge',
      '@swc/core',
      '@swc/wasm',
    ],
  },
}

export default nextConfig
