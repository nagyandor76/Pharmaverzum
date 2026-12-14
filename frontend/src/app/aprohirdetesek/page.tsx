import type { Metadata } from "next";
import Link from "next/link";
import { excerpt, oneOf, query } from "@/components/listings";
import { PageHead, Tag } from "@/components/ui";
import { AD_CATEGORIES, fmtDate, ft, OFFER_KINDS } from "@/lib/format";
import { getSession, serverApi } from "@/lib/server-api";
import type { ClassifiedAd } from "@/lib/types";

const DESCRIPTION = "Patikai bútor, eszköz, szolgáltatás kínálása vagy keresése. Értékelés nincs, a hirdető sikeres ügyleteinek száma látszik.";

export const metadata: Metadata = {
  title: "Apróhirdetések",
  description: DESCRIPTION,
  alternates: { canonical: "/aprohirdetesek" },
};

export default async function Page({ searchParams }: PageProps<"/aprohirdetesek">) {
  const sp = await searchParams;
  const kategoria = oneOf(sp.kategoria, AD_CATEGORIES);
  const tipus = oneOf(sp.tipus, OFFER_KINDS);
  const [session, ads] = await Promise.all([
    getSession(),
    serverApi<ClassifiedAd[]>("/api/public/ads" + query({ category: kategoria, kind: tipus })),
  ]);
  const link = (k: string, t: string) => "/aprohirdetesek" + query({ kategoria: k, tipus: t });

  return (
    <>
      <PageHead title="Apróhirdetések">{DESCRIPTION}</PageHead>
      <div className="row between" style={{ marginBottom: 14 }}>
        <nav className="chips" aria-label="Kategória">
          <Link className={"chipbtn" + (!kategoria ? " on" : "")} href={link("", tipus)}>Összes</Link>
          {Object.entries(AD_CATEGORIES).map(([k, l]) => (
            <Link key={k} className={"chipbtn" + (kategoria === k ? " on" : "")} href={link(k, tipus)}>{l}</Link>
          ))}
        </nav>
        <nav className="chips" aria-label="Típus">
          <Link className={"chipbtn" + (!tipus ? " on" : "")} href={link(kategoria, "")}>Mind</Link>
          {Object.entries(OFFER_KINDS).map(([k, l]) => (
            <Link key={k} className={"chipbtn" + (tipus === k ? " on" : "")} href={link(kategoria, k)}>{l}</Link>
          ))}
        </nav>
      </div>
      {ads?.length ? (
        <div className="grid g3">
          {ads.map((a) => (
            <div key={a.id} className="card lst-card">
              <div className="row between">
                <Tag kind={a.offerKind === "wanted" ? "warn" : undefined}>{OFFER_KINDS[a.offerKind]}</Tag>
                <span className="tiny muted">{AD_CATEGORIES[a.category]}</span>
              </div>
              <h3 style={{ margin: 0 }}><Link href={`/aprohirdetesek/${a.id}`}>{a.title}</Link></h3>
              <div className="small muted">{a.place} · {fmtDate(a.publishedAt, false)}</div>
              <p className="small" style={{ margin: 0 }}>{excerpt(a.description)}</p>
              <div className="price">{a.priceHuf != null ? ft(a.priceHuf) : <span className="muted small">Ár: megegyezés szerint</span>}</div>
              <div className="small">{a.contactName}{session && a.phone ? ` · ${a.phone}` : ""}</div>
              <div className="row between">
                <Tag kind="grey">{a.successfulDeals} sikeres ügylet</Tag>
                <Link className="btn sm sec" href={`/aprohirdetesek/${a.id}`}>Részletek</Link>
              </div>
            </div>
          ))}
        </div>
      ) : <div className="card"><div className="empty">Nincs ilyen hirdetés.</div></div>}
    </>
  );
}
