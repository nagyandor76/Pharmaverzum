import type { Metadata } from "next";
import Link from "next/link";
import { CountySelect, FilterForm, ImagePlaceholder, numParam, oneOf, query, tenureText } from "@/components/listings";
import { PageHead } from "@/components/ui";
import { mft, PHARMACY_TYPES, TENURES } from "@/lib/format";
import { serverApi } from "@/lib/server-api";
import type { County, SaleListingCard } from "@/lib/types";

const DESCRIPTION = "Eladó gyógyszertárak, névvel vagy anonim módon. A legfontosabb adat a nettó havi árbevétel; az irányár nem kötelező.";

export const metadata: Metadata = {
  title: "Eladó patikák",
  description: DESCRIPTION,
  alternates: { canonical: "/elado-patikak" },
};

const M = 1_000_000;

export default async function Page({ searchParams }: PageProps<"/elado-patikak">) {
  const sp = await searchParams;
  const f = {
    megye: numParam(sp.megye),
    minbev: numParam(sp.minbev),
    maxbev: numParam(sp.maxbev),
    maxar: numParam(sp.maxar),
    ingatlan: oneOf(sp.ingatlan, TENURES),
    tipus: oneOf(sp.tipus, PHARMACY_TYPES),
  };
  const mill = (v: string) => (v ? Number(v) * M : undefined);
  const [counties, rows] = await Promise.all([
    serverApi<County[]>("/api/ref/counties"),
    serverApi<SaleListingCard[]>("/api/public/sales" + query({
      countyId: f.megye, minRevenue: mill(f.minbev), maxRevenue: mill(f.maxbev), maxPrice: mill(f.maxar),
      tenure: f.ingatlan, pharmacyType: f.tipus,
    })),
  ]);

  return (
    <>
      <PageHead title="Eladó patikák">{DESCRIPTION}</PageHead>
      <FilterForm action="/elado-patikak">
        <CountySelect counties={counties} value={f.megye} />
        <div className="field">
          <span className="lab">Nettó havi árbevétel (M Ft)</span>
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <input type="number" name="minbev" min={0} placeholder="min" defaultValue={f.minbev} aria-label="Minimum árbevétel, millió forint" />
            <input type="number" name="maxbev" min={0} placeholder="max" defaultValue={f.maxbev} aria-label="Maximum árbevétel, millió forint" />
          </div>
        </div>
        <div className="field">
          <label className="lab" htmlFor="maxar">Max. irányár (M Ft)</label>
          <input id="maxar" type="number" name="maxar" min={0} defaultValue={f.maxar} />
        </div>
        <div className="field">
          <label className="lab" htmlFor="ingatlan">Ingatlan</label>
          <select id="ingatlan" name="ingatlan" defaultValue={f.ingatlan}>
            <option value="">Mindegy</option>
            {Object.entries(TENURES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div className="field">
          <label className="lab" htmlFor="tipus">Gyógyszertár típusa</label>
          <select id="tipus" name="tipus" defaultValue={f.tipus}>
            <option value="">Mindegy</option>
            {Object.entries(PHARMACY_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
      </FilterForm>
      {rows?.length ? (
        <div className="grid g3">{rows.map((s) => <SaleCard key={s.id} s={s} />)}</div>
      ) : <div className="card"><div className="empty">Nincs a szűrésnek megfelelő hirdetés.</div></div>}
    </>
  );
}

function SaleCard({ s }: { s: SaleListingCard }) {
  return (
    <div className="card lst-card">
      <ImagePlaceholder count={s.imageCount} icon="shop" />
      <div className="row between">
        <span className="tiny muted">{PHARMACY_TYPES[s.pharmacyType] ?? s.pharmacyType}</span>
        {s.isAnonymous && <span className="tag grey">Anonim</span>}
      </div>
      <h3 style={{ margin: 0 }}><Link href={`/elado-patikak/${s.id}`}>{s.title}</Link></h3>
      <div className="small muted">{s.place}</div>
      <dl className="kv">
        <dt>Nettó havi árbevétel</dt><dd>{mft(s.netMonthlyRevenueHuf)}</dd>
        <dt>Éves (×12)</dt><dd>{mft(s.netMonthlyRevenueHuf * 12)}</dd>
        <dt>Ingatlan</dt><dd>{tenureText(s)}</dd>
      </dl>
      <div className="price">{s.askingPriceHuf ? mft(s.askingPriceHuf) : "Ár megegyezés szerint"}</div>
      <div className="row"><Link className="btn sm" href={`/elado-patikak/${s.id}`}>Részletek</Link></div>
    </div>
  );
}
