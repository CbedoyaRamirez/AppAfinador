import type { MetadataRoute } from "next";
import { withBase } from "@/lib/base-path";

export const dynamic = "force-static";

/** PWA manifest (RNF-05). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Afinador cromático y probador de armónicas",
    short_name: "Afinador",
    description: "Afinador de guitarra y bajo de alta precisión y probador de armónicas. Funciona sin conexión.",
    lang: "es",
    start_url: withBase("/"),
    scope: withBase("/"),
    display: "standalone",
    orientation: "portrait",
    background_color: "#07080a",
    theme_color: "#07080a",
    categories: ["music", "utilities"],
    icons: [
      { src: withBase("/icons/icon-192.png"), sizes: "192x192", type: "image/png", purpose: "any" },
      { src: withBase("/icons/icon-512.png"), sizes: "512x512", type: "image/png", purpose: "any" },
      { src: withBase("/icons/icon-maskable-512.png"), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
