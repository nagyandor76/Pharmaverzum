import type { Metadata } from "next";
import Link from "next/link";
import { Stars } from "@/components/Stars";
import { PageHead } from "@/components/ui";
import { getSession, serverApi } from "@/lib/server-api";
import type { County, ToplistRow } from "@/lib/types";

export const metadata: Metadata = {
  title: "Helyettes gyógyszerészek toplistája",
  description: "A legtöbbet helyettesítő és legjobbra értékelt gyógyszerészek. Pont jár minden teljesített helyettesítési óráért.",
  alternates: { canonical: "/toplista" },
};

export default async function Page({ searchParams }: PageProps<"/toplista">) {
  const sp = await searchParams;
  const sort = sp.rendezes === "ertekeles" ? "rating" : "points";
  const countyId = typeof sp.megye === "string" && /^\d+$/.test(sp.megye) ? sp.megye : "";
  const [session, counties, rows] = await Promise.all([
    getSession(),
    serverApi<County[]>("/api/ref/counties"),
    serverApi<ToplistRow[]>(`/api/toplist?sort=${sort}${countyId ? `&countyId=${countyId}` : ""}`),
  ]);
  const link = (r: string) => `/toplista?rendezes=${r}${countyId ? `&megye=${countyId}` : ""}`;

  return (
    <>
      <PageHead title="Toplista">
        Pont jár minden teljesített helyettesítési óráért. {session ? "" : "A teljes nevek belépés után láthatók."}
      </PageHead>
      <div className="card">
        <div className="row between" style={{ marginBottom: 12 }}>
          <div className="tabs" style={{ margin: 0, border: 0 }}>
            <Link className={"btn sm " + (sort === "points" ? "" : "ghost")} href={link("pont")}>Pontszám szerint</Link>
            <Link className={"btn sm " + (sort === "rating" ? "" : "ghost")} href={link("ertekeles")}>Értékelés szerint</Link>
          </div>
          <form className="row" method="get">
            <input type="hidden" name="rendezes" value={sort === "rating" ? "ertekeles" : "pont"} />
            <label className="lab" htmlFor="megye" style={{ margin: 0 }}>Megye</label>
            <select id="megye" name="megye" defaultValue={countyId}>
              <option value="">Országos</option>
              {(counties ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <button className="btn sec sm" type="submit">Szűrés</button>
          </form>
        </div>
        {rows?.length ? (
          <div className="tablewrap">
            <table>
              <thead><tr><th>#</th><th>Gyógyszerész</th><th>Terület</th><th>Pont</th><th>Értékelés</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.pharmacistId}>
                    <td>{r.rank}.</td>
                    <td>{session?.mode === "pharmacy" ? <Link href={`/helyettesek/${r.pharmacistId}`}>{r.name}</Link> : r.name}</td>
                    <td className="small">{r.area}</td>
                    <td><b>{r.points}</b></td>
                    <td><Stars avg={r.avgStars} n={r.reviewCount} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="empty">Nincs találat.</div>}
      </div>
    </>
  );
}
