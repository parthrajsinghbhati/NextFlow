import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  serverExternalPackages: ['@ffmpeg-installer/ffmpeg'],
  outputFileTracingIncludes: {
    '/api/run': ['node_modules/@ffmpeg-installer/**/*'],
    '/api/runs/*/events': ['node_modules/@ffmpeg-installer/**/*'],
  },
};

export default nextConfig;
