import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Keep strict mode off: the WhatsApp dashboard uses polling, browser SDK
  // listeners and optimistic UI where double-invocation in dev causes noise.
  reactStrictMode: false,
};

export default nextConfig;
