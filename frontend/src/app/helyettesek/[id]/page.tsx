import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RequireMode } from "@/components/RequireMode";
import { Stars } from "@/components/Stars";
import { PageHead, Tag } from "@/components/ui";
import { ago, EMPLOYMENT, fmtDate, huf, slotText } from "@/lib/format";
import { getSession, serverApi } from "@/lib/server-api";
import type { LocumDetail } from "@/lib/types";

export const metadata: Metadata = { title: "Helyettes profilja", robots: { index: false } };

export default async function Page({ params }: PageProps<"/helyettesek/[id]">) {
  const session = await getSession();
  if (session?.mode !== "pharmacy") return <RequireMode session={session} mode="pharmacy" title="Helyettes profilja" />;
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const d = await serverApi<LocumDetail>(`/api/pharmacy/locums/${id}`);
  if (!d) notFound();
  const p = d.card;
  const byDay = new Map<string, typeof d.availability>();
  for (const a of d.availability) byDay.set(a.day, [...(byDay.get(a.day) ?? []), a]);

  return (
    <>
      <PageHead title={p.displayName} actions={
        <Link className="btn sec" href={`/uzenetek?partner=${p.pharmacistId}&nev=${encodeURIComponent(p.displayName)}`}>Üzenet küldése</Link>
      }>
        <Stars avg={p.avgStars} n={p.reviewCount} /> · {p.points} pont
      </PageHead>
      <div className="grid g2">
        <div className="card">
          <h2>Adatok</h2>
          <div className="row" style={{ marginBottom: 8 }}>
            {p.isConnected && <Tag kind="green">Kapcsolat</Tag>}
            {p.isPrivate && <Tag kind="grey">Privát profil</Tag>}
            {p.coversMe ? <Tag>Lefedi a patikáját</Tag> : <Tag kind="warn">Nem fedi le a patikáját</Tag>}
          </div>
          <dl className="kv">
            <dt>Terület</dt><dd>{p.area || "–"}</dd>
            <dt>Óradíj</dt><dd>{huf(p.hourlyRateHuf)}</dd>
            {p.employmentForm && <><dt>Forma</dt><dd>{EMPLOYMENT[p.employmentForm]}</dd></>}
            {p.yearsOfExperience != null && <><dt>Tapasztalat</dt><dd>{p.yearsOfExperience} év</dd></>}
            <dt>Telefon</dt><dd>{p.phone}</dd>
          </dl>
          {d.bio && <><h3 style={{ marginTop: 14 }}>Bemutatkozás</h3><p>{d.bio}</p></>}
        </div>
        <div className="card">
          <h2>Szabad idő</h2>
          {byDay.size ? (
            <div className="list">
              {[...byDay].map(([day, list]) => (
                <div className="li" key={day}>
                  <div className="grow"><b>{fmtDate(day)}</b><div className="small muted">{list.map(slotText).join(", ")}</div></div>
                  <Link className="btn ghost sm" href={`/igenyeim?nap=${day}`}>Igény erre a napra</Link>
                </div>
              ))}
            </div>
          ) : <div className="empty">Nincs megadott szabad ideje a következő 3 hónapban.</div>}
        </div>
      </div>
      <div className="card" style={{ marginTop: 14 }}>
        <h2>Értékelések gyógyszertáraktól</h2>
        {d.reviews.length ? (
          <div className="list">
            {d.reviews.map((r, i) => (
              <div className="li" key={i} style={{ alignItems: "flex-start" }}>
                <div className="grow">
                  <Stars avg={r.stars} /> <b>{r.fromName}</b> <span className="tiny muted">{ago(r.createdAt)}</span>
                  {r.text && <div className="small">{r.text}</div>}
                </div>
              </div>
            ))}
          </div>
        ) : <div className="empty">Még nincs értékelése.</div>}
      </div>
    </>
  );
}
