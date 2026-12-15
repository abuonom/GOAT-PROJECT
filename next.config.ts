import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // `npm run check:build` compila in una cartella a parte, per non toccare quella del server di sviluppo
  distDir: process.env.CHECK_BUILD ? ".next-check" : ".next",
};

export default nextConfig;
