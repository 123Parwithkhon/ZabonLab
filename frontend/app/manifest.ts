import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "ЗабонЛаб",
    short_name: "ЗабонЛаб",
    description: "Платформаи таълимӣ оид ба забоншиносии рақамии забони тоҷикӣ",
    lang: "tg",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    screenshots: [
      { src: "/screen-wide.png", sizes: "1280x800", type: "image/png", form_factor: "wide" },
      { src: "/screen-phone.png", sizes: "780x1688", type: "image/png", form_factor: "narrow" },
    ],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
