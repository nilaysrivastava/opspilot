import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  async redirects() {
    return [{ source: "/evals", destination: "/research", permanent: true }];
  },
};

export default nextConfig;
