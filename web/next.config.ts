import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // App interna con datos por usuario: todo se renderiza en cada request.
  cacheComponents: false,
  serverExternalPackages: [],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
