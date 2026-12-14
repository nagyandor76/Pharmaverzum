import type { MetadataRoute } from "next";
import { serverApi } from "@/lib/server-api";
import type { SitemapItem } from "@/lib/types";

// Futásidőben renderel, hogy a PUBLIC_SITE_URL a deploy környezetéből jöjjön.
export const dynamic = "force-dynamic";

const SITE = process.env.PUBLIC_SITE_URL ?? "http://localhost:3000";

const PATH: Record<SitemapItem["kind"], string> = { job: "/allasok", sale: "/elado-patikak", ad: "/aprohirdetesek" };

// A nyilvános oldalak és az aktív hirdetések. Az álláskeresők (személyek) szándékosan nem kerülnek bele.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = ["", "/helyettesites", "/toplista", "/allasok", "/elado-patikak", "/aprohirdetesek"].map((p) => ({
    url: SITE + p,
    changeFrequency: "daily",
    priority: p === "" ? 1 : 0.7,
  }));
  const items = (await serverApi<SitemapItem[]>("/api/public/sitemap-items").catch(() => null)) ?? [];
  return [
    ...pages,
    ...items.map((i) => ({ url: `${SITE}${PATH[i.kind]}/${i.id}`, lastModified: i.updatedAt, changeFrequency: "weekly" as const, priority: 0.6 })),
  ];
}
