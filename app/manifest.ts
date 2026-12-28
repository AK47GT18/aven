import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Aven Malawi — Jobs & Scholarships",
    short_name: "Aven Malawi",
    description:
      "Verified jobs, scholarships, CV templates, and mobile alerts for Malawi.",
    start_url: "/",
    display: "standalone",
    background_color: "#F8FAFC",
    theme_color: "#16A34A",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
      {
        src: "/images/aven-logo.jpg",
        sizes: "512x512",
        type: "image/jpeg",
      },
    ],
  };
}
