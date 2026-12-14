import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Contact, excerpt, ImagePlaceholder } from "@/components/listings";
import { PageHead, Tag } from "@/components/ui";
import { AD_CATEGORIES, fmtDate, ft, OFFER_KINDS } from "@/lib/format";
import { getSession, serverApi } from "@/lib/server-api";
import type { ClassifiedAd } from "@/lib/types";

const load = cache(async (id: string) => (/^\d+$/.test(id) ? serverApi<ClassifiedAd>(`/api/public/ads/${id}`) : null));

export async function generateMetadata({ params }: PageProps<"/aprohirdetesek/[id]">): Promise<Metadata> {
  const a = await load((await params).id);
  if (!a) return { title: "Apróhirdetés" };
  return {
    title: `${a.title} – ${a.place}`,
    description: excerpt(a.description, 155),
    alternates: { canonical: `/aprohirdetesek/${a.id}` },
  };
}

export default async function Page({ params }: PageProps<"/aprohirdetesek/[id]">) {
  const [a, session] = await Promise.all([load((await params).id), getSession()]);
  if (!a) notFound();

  return (
    <>
      <p className="small"><Link href="/aprohirdetesek">← Vissza az apróhirdetésekhez</Link></p>
      <PageHead title={a.title}>{AD_CATEGORIES[a.category]} · {a.place}</PageHead>
      <div className="grid g2">
        <div className="card lst-card">
          <ImagePlaceholder count={a.imageCount} icon="tag" />
          <div className="row"><Tag kind={a.offerKind === "wanted" ? "warn" : undefined}>{OFFER_KINDS[a.offerKind]}</Tag></div>
          <div className="price">{a.priceHuf != null ? ft(a.priceHuf) : "Ár: megegyezés szerint"}</div>
          <p style={{ whiteSpace: "pre-line", marginTop: 0 }}>{a.description}</p>
        </div>
        <div className="card">
          <h2>Hirdető</h2>
          <Contact name={a.contactName} phone={a.phone} email={a.email} loggedIn={!!session} />
          <dl className="kv" style={{ marginTop: 10 }}>
            <dt>Sikeres ügyletek</dt><dd>{a.successfulDeals}</dd>
            <dt>Feladva</dt><dd>{fmtDate(a.publishedAt, false)}</dd>
          </dl>
        </div>
      </div>
    </>
  );
}
