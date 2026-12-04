import type { MetadataRoute } from "next";

/** The installable app (PWA). Next links this file on every page. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "BreadTrans - Tự học tiếng Anh",
    short_name: "BreadTrans",
    description: "Nền tảng tự học tiếng Anh theo kỹ năng, cấp độ và chủ đề.",
    lang: "vi",
    // A signed-in learner is sent on to the dashboard from here.
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#fbfaf8",
    theme_color: "#fbfaf8",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
