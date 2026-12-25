import type { NextConfig } from "next";
import { networkInterfaces } from "node:os";

import createNextIntlPlugin from "next-intl/plugin";

const apiUrl = process.env.API_URL ?? "http://127.0.0.1:8010";

// Адреса этого компьютера в домашней сети: без них режим разработки не работает с телефона.
const ownAddresses = Object.values(networkInterfaces()).flatMap((list) => (list ?? []).map((item) => item.address));

const isDev = process.env.NODE_ENV === "development";

/** Что странице разрешено загружать. Next.js вставляет свои скрипты прямо в страницу, поэтому нужен unsafe-inline. */
const contentPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://tile.openstreetmap.org",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentPolicy },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Другая папка сборки нужна, чтобы проверять сайт рядом с уже запущенным.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  allowedDevOrigins: ownAddresses,
  // Записи речи бывают до 20 МБ, а по умолчанию сайт передаёт серверу не больше 10.
  experimental: { proxyClientMaxBodySize: "25mb" },
  // Сайт и сервер для браузера живут на одном адресе, поэтому cookie входа остаётся своей.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/:path*` }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default createNextIntlPlugin("./i18n/request.ts")(nextConfig);
