import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  async rewrites() {
    return [
      { source: "/tmdb-posters/:path*", destination: "https://image.tmdb.org/t/p/w500/:path*" },
      { source: "/api/:path*", destination: `${process.env.BACKEND_URL || "http://localhost:8080"}/api/:path*` },
      { source: "/oauth/providers", destination: `${process.env.AUTH_INTERNAL_URL || "http://localhost:4567"}/auth/providers` },
    ];
  },
  async headers() {
    return [{ source: "/auth/callback", headers: [{ key: "Referrer-Policy", value: "no-referrer" }, { key: "Cache-Control", value: "no-store" }] }];
  },
};

export default nextConfig;
