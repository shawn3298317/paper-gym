import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const css = { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } };

// gym.py serves the built files. In development, Next.js serves them and passes API calls on to gym.py.
export default function config(phase: string): NextConfig {
  if (phase !== PHASE_DEVELOPMENT_SERVER) return { output: "export", trailingSlash: true, turbopack: css };
  const gym = `http://localhost:${process.env.GYM_PORT ?? 8765}`;
  return { turbopack: css, rewrites: async () => [{ source: "/api/:path*", destination: `${gym}/api/:path*` }] };
}
