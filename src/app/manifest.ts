import type { MetadataRoute } from "next";

export const dynamic = "force-static";

/** PWA manifest (RNF-05). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Afinador cromático y probador de armónicas",
    short_name: "Afinador",
    description: "Afinador de guitarra y bajo de alta precisión y probador de armónicas. Funciona sin conexión.",
    lang: "es",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#07080a",
    theme_color: "#07080a",
    categories: ["music", "utilities"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
