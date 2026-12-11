import type { MetadataRoute } from "next";

// Futásidőben renderel, hogy a PUBLIC_SITE_URL a deploy környezetéből jöjjön.
export const dynamic = "force-dynamic";

const SITE = process.env.PUBLIC_SITE_URL ?? "http://localhost:3000";

// A nyilvános oldalak. A 2–3. szakaszban ide kerülnek az egyes álláshirdetések és eladó patikák is.
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/helyettesites", "/toplista", "/allasok", "/elado-patikak", "/aprohirdetesek"].map((p) => ({
    url: SITE + p,
    changeFrequency: "daily",
    priority: p === "" ? 1 : 0.7,
  }));
}
