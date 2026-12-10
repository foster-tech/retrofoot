import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  output: process.env.RETROFOOT_STANDALONE === "1" ? "standalone" : undefined,
};

export default nextConfig;
