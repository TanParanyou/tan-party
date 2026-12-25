import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // ESLint runs centrally via `pnpm turbo run lint` using the root flat config.
  eslint: { ignoreDuringBuilds: true },
  transpilePackages: ["@tan-party/contracts"],
  webpack: (config) => {
    config.resolve.extensionAlias = {
      ".js": [".ts", ".tsx", ".js"],
      ".mjs": [".mts", ".mjs"]
    };
    return config;
  }
};

export default nextConfig;
