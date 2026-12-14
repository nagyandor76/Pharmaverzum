import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Contact, excerpt, ImagePlaceholder, tenureText } from "@/components/listings";
import { PageHead } from "@/components/ui";
import { fmtDate, mft, PHARMACY_TYPES } from "@/lib/format";
import { getSession, serverApi } from "@/lib/server-api";
import type { SaleListingDetail } from "@/lib/types";

const load = cache(async (id: string) => (/^\d+$/.test(id) ? serverApi<SaleListingDetail>(`/api/public/sales/${id}`) : null));

export async function generateMetadata({ params }: PageProps<"/elado-patikak/[id]">): Promise<Metadata> {
  const d = await load((await params).id);
  if (!d) return { title: "Eladó patika" };
  return {
    title: `${d.card.title} – ${d.card.place}`,
    description: excerpt(d.description, 155),
    alternates: { canonical: `/elado-patikak/${d.card.id}` },
  };
}

export default async function Page({ params }: PageProps<"/elado-patikak/[id]">) {
  const [d, session] = await Promise.all([load((await params).id), getSession()]);
  if (!d) notFound();
  const s = d.card;

  return (
    <>
      <p className="small"><Link href="/elado-patikak">← Vissza az eladó patikákhoz</Link></p>
      <PageHead title={s.title}>{PHARMACY_TYPES[s.pharmacyType] ?? s.pharmacyType} · {s.place}</PageHead>
      <div className="grid g2">
        <div className="card lst-card">
          <ImagePlaceholder count={s.imageCount} icon="shop" />
          <div className="price">{s.askingPriceHuf ? `Irányár: ${mft(s.askingPriceHuf)}` : "Ár megegyezés szerint"}</div>
          <h2>Leírás</h2>
          <p style={{ whiteSpace: "pre-line", marginTop: 0 }}>{d.description}</p>
        </div>
        <div className="card">
          <h2>Adatok</h2>
          <dl className="kv">
            <dt>Nettó havi árbevétel</dt><dd>{mft(s.netMonthlyRevenueHuf)}</dd>
            <dt>Éves (×12)</dt><dd>{mft(s.netMonthlyRevenueHuf * 12)}</dd>
            <dt>Ingatlan</dt><dd>{tenureText(s)}</dd>
            {d.propertyAreaSqm != null && <><dt>Ingatlan alapterülete</dt><dd>{d.propertyAreaSqm} m²</dd></>}
            {d.floorAreaSqm != null && <><dt>Patika alapterülete</dt><dd>{d.floorAreaSqm} m²</dd></>}
            {d.staffCount != null && <><dt>Munkatársak</dt><dd>{d.staffCount} fő</dd></>}
            {d.openingHours && <><dt>Nyitvatartás</dt><dd>{d.openingHours}</dd></>}
            {d.handoverDate && <><dt>Átadás</dt><dd>{fmtDate(d.handoverDate, false)}</dd></>}
            {d.address && <><dt>Cím</dt><dd>{d.address}</dd></>}
            <dt>Feladva</dt><dd>{fmtDate(s.publishedAt, false)}</dd>
          </dl>
          <h3 style={{ marginTop: 14 }}>Kapcsolat</h3>
          {s.isAnonymous
            ? <div className="note">Anonim hirdetés. Érdeklődés bejelentkezés után, üzenetben.</div>
            : <Contact name={d.contactName} phone={d.phone} email={d.email} loggedIn={!!session} />}
        </div>
      </div>
    </>
  );
}
