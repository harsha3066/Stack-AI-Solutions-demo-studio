import os from "node:os";
import type { NextConfig } from "next";

/**
 * This computer's local-network addresses (Wi-Fi / Ethernet). The dev server only serves its live-reload and
 * dev assets to localhost by default; listing these lets a phone on the same Wi-Fi open the demos from the
 * "Scan QR" code. Development only: production servers don't use this setting.
 */
function lanHosts(): string[] {
  const hosts: string[] = [];
  for (const addrs of Object.values(os.networkInterfaces())) {
    for (const a of addrs ?? []) {
      if (a.family === "IPv4" && !a.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)) hosts.push(a.address);
    }
  }
  return hosts;
}

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: lanHosts(),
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
