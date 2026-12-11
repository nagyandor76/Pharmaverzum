import type { Metadata } from "next";
import Link from "next/link";
import { HuMap } from "@/components/HuMap";
import { LoginButton } from "@/components/Shell";
import { Stars } from "@/components/Stars";
import { PageHead, Tag } from "@/components/ui";
import { EMPLOYMENT, huf, initials } from "@/lib/format";
import { getSession, serverApi } from "@/lib/server-api";
import type { County, CountyCount, LocumCard } from "@/lib/types";

export const metadata: Metadata = {
  title: "Helyettes gyógyszerészek megyénként",
  description: "Hány helyettes gyógyszerész vállal munkát Magyarország egyes megyéiben. Gyógyszertáraknak naptáras helyettes-kereséssel.",
  alternates: { canonical: "/helyettesites" },
};

export default async function Page({ searchParams }: PageProps<"/helyettesites">) {
  const session = await getSession();
  const map = (await serverApi<CountyCount[]>("/api/public/locum-map")) ?? [];
  const counts = Object.fromEntries(map.map((c) => [c.countyName, c.locums]));
  const state = Object.fromEntries(map.map((c) => [c.countyName, c.locums >= 3 ? "on" : c.locums > 0 ? "part" : undefined])) as Record<string, "on" | "part" | undefined>;

  const heat = (
    <div className="card">
      <HuMap state={state} counts={counts} />
      <div className="legend">
        <span><i style={{ background: "#eef4f7", border: "1px solid #7ea6bb" }} />nincs helyettes</span>
        <span><i style={{ background: "#8fd3f2" }} />1–2 helyettes</span>
        <span><i style={{ background: "var(--sky)" }} />3 vagy több</span>
      </div>
    </div>
  );

  if (session?.mode !== "pharmacy") {
    return (
      <>
        <PageHead title="Helyettesek térképe" actions={
          !session ? <LoginButton mode="pharmacy">Belépés gyógyszertárként</LoginButton>
            : <Link className="btn" href="/naptar">Naptáram</Link>
        }>
          Hány helyettes gyógyszerész vállal munkát az egyes megyékben. A nevek és a naptárak gyógyszertárként belépve láthatók.
        </PageHead>
        {heat}
      </>
    );
  }

  const sp = await searchParams;
  const countyId = typeof sp.megye === "string" && /^\d+$/.test(sp.megye) ? Number(sp.megye) : null;
  const all = sp.mind === "1";
  const counties = (await serverApi<County[]>("/api/ref/counties")) ?? [];
  const qs = new URLSearchParams();
  if (countyId) qs.set("countyId", String(countyId));
  if (!all) qs.set("coversMe", "true");
  const locums = (await serverApi<LocumCard[]>(`/api/pharmacy/locums?${qs}`)) ?? [];

  return (
    <>
      <PageHead title="Helyettesek" actions={<Link className="btn" href="/igenyeim">Helyettes keresése naptárból</Link>}>
        A helyettes gyógyszerészek, akiket lát. Alapból azok, akiknek a területe lefedi a patikáját.
      </PageHead>
      <form className="card row" style={{ marginBottom: 14 }} method="get">
        <div className="field">
          <label className="lab" htmlFor="megye">Megye</label>
          <select id="megye" name="megye" defaultValue={countyId ?? ""}>
            <option value="">Mindegy</option>
            {counties.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <label className="check"><input type="checkbox" name="mind" value="1" defaultChecked={all} /> Azokat is, akik nem fedik le a patikámat</label>
        <button className="btn sec" type="submit">Szűrés</button>
      </form>
      {locums.length ? (
        <div className="grid g2">
          {locums.map((p) => (
            <div className="card" key={p.pharmacistId}>
              <div className="row">
                <span className="avatar lg">{initials(p.displayName)}</span>
                <div style={{ flex: 1 }}>
                  <h3 style={{ margin: 0 }}>{p.displayName}</h3>
                  <div className="small"><Stars avg={p.avgStars} n={p.reviewCount} /> · {p.points} pont</div>
                </div>
                {p.isConnected && <Tag kind="green">Kapcsolat</Tag>}
                {p.isPrivate && <Tag kind="grey">Privát</Tag>}
              </div>
              <dl className="kv" style={{ marginTop: 12 }}>
                <dt>Terület</dt><dd>{p.area || "–"}{p.coversMe ? "" : " (nem fedi le a patikáját)"}</dd>
                <dt>Óradíj</dt><dd>{huf(p.hourlyRateHuf)}</dd>
                {p.employmentForm && <><dt>Forma</dt><dd>{EMPLOYMENT[p.employmentForm]}</dd></>}
                <dt>Telefon</dt><dd>{p.phone}</dd>
                <dt>Szabad napok</dt><dd>{p.freeDaysNext30} nap a következő 30 napban</dd>
              </dl>
              <div className="row" style={{ marginTop: 12 }}>
                <Link className="btn sec sm" href={`/helyettesek/${p.pharmacistId}`}>Profil és naptár</Link>
                <Link className="btn ghost sm" href={`/uzenetek?partner=${p.pharmacistId}&nev=${encodeURIComponent(p.displayName)}`}>Üzenet</Link>
              </div>
            </div>
          ))}
        </div>
      ) : <div className="card"><div className="empty">Nincs a szűrésnek megfelelő helyettes.</div></div>}
      <h2 style={{ marginTop: 22 }}>Országos térkép</h2>
      {heat}
    </>
  );
}
