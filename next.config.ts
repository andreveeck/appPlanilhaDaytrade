import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // App pessoal, offline: export estático para deploy de custo zero.
  output: "export",
  reactStrictMode: true,
  // Há um package-lock.json na pasta pai; fixa a raiz no diretório do app.
  outputFileTracingRoot: process.cwd(),
  // sql.js precisa carregar o .wasm sem ser empacotado como módulo.
  webpack: (config) => {
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
    };
    return config;
  },
};

export default nextConfig;
