import type { MetadataRoute } from "next";

// Futásidőben renderel, hogy a PUBLIC_SITE_URL a deploy környezetéből jöjjön.
export const dynamic = "force-dynamic";

const SITE = process.env.PUBLIC_SITE_URL ?? "http://localhost:3000";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/igenyeim", "/naptar", "/teruletem", "/foglalasok", "/uzenetek", "/profil", "/helyettesek/"],
    },
    sitemap: `${SITE}/sitemap.xml`,
  };
}
