import type { MetadataRoute } from "next";

const BASE = "https://examini-psi.vercel.app";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api/", "/favoris", "/notifications"],
    },
    sitemap: `${BASE}/sitemap.xml`,
  };
}
