import type { Metadata } from "next";
import Link from "next/link";
import { Contact, CountySelect, excerpt, FilterForm, numParam, oneOf, query } from "@/components/listings";
import { PageHead, Tag } from "@/components/ui";
import { fmtDate, JOB_TITLES, QUALIFICATIONS } from "@/lib/format";
import { getSession, serverApi } from "@/lib/server-api";
import type { County, JobPosting, JobSeeker } from "@/lib/types";

const DESCRIPTION = "Főállású gyógyszerészi állások és álláskereső gyógyszerészek, szakasszisztensek.";

// Az Álláskeresés nézetben személyek szerepelnek: ezt a keresők ne indexeljék.
export async function generateMetadata({ searchParams }: PageProps<"/allasok">): Promise<Metadata> {
  const seekers = (await searchParams).nezet === "kereses";
  return {
    title: seekers ? "Álláskeresők" : "Állások",
    description: DESCRIPTION,
    alternates: { canonical: "/allasok" },
    robots: seekers ? { index: false, follow: true } : undefined,
  };
}

export default async function Page({ searchParams }: PageProps<"/allasok">) {
  const sp = await searchParams;
  const seekers = sp.nezet === "kereses";
  const countyId = numParam(sp.megye);
  const jobTitle = oneOf(sp.munkakor, JOB_TITLES);
  const [session, counties] = await Promise.all([getSession(), serverApi<County[]>("/api/ref/counties")]);

  return (
    <>
      <PageHead title="Állások">{DESCRIPTION}</PageHead>
      <div className="tabs" role="tablist">
        <Link role="tab" aria-selected={!seekers} className={"btn sm " + (seekers ? "ghost" : "")} href="/allasok">Állásajánlat</Link>
        <Link role="tab" aria-selected={seekers} className={"btn sm " + (seekers ? "" : "ghost")} href="/allasok?nezet=kereses">Álláskeresés</Link>
      </div>
      {seekers
        ? <Seekers counties={counties} countyId={countyId} loggedIn={!!session} />
        : <Offers counties={counties} countyId={countyId} jobTitle={jobTitle} loggedIn={!!session} />}
    </>
  );
}

async function Offers({ counties, countyId, jobTitle, loggedIn }: { counties: County[] | null; countyId: string; jobTitle: string; loggedIn: boolean }) {
  const jobs = (await serverApi<JobPosting[]>("/api/public/jobs" + query({ countyId, jobTitle }))) ?? [];
  return (
    <>
      <FilterForm action="/allasok">
        <CountySelect counties={counties} value={countyId} />
        <div className="field">
          <label className="lab" htmlFor="munkakor">Munkakör</label>
          <select id="munkakor" name="munkakor" defaultValue={jobTitle}>
            <option value="">Összes</option>
            {Object.entries(JOB_TITLES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
      </FilterForm>
      {jobs.length ? (
        <div className="grid g2">
          {jobs.map((j) => (
            <div key={j.id} className="card lst-card">
              <div className="row between">
                <h3 style={{ margin: 0 }}><Link href={`/allasok/${j.id}`}>{JOB_TITLES[j.jobTitle] ?? j.jobTitle}</Link></h3>
                <Tag>{j.weeklyHours} óra/hét</Tag>
              </div>
              <div className="small"><b>{j.pharmacyName}</b> · {j.place}</div>
              <p className="small muted" style={{ margin: 0 }}>{excerpt(j.description)}</p>
              <dl className="kv">
                <dt>Bér</dt><dd>{j.salaryText || "Megegyezés szerint"}</dd>
                <dt>Kezdés</dt><dd>{fmtDate(j.startDate, false)}</dd>
                {loggedIn && j.phone && <><dt>Telefon</dt><dd>{j.phone}</dd></>}
              </dl>
              <div className="row"><Link className="btn sm sec" href={`/allasok/${j.id}`}>Részletek</Link></div>
            </div>
          ))}
        </div>
      ) : <div className="card"><div className="empty">Nincs a szűrésnek megfelelő álláshirdetés.</div></div>}
    </>
  );
}

async function Seekers({ counties, countyId, loggedIn }: { counties: County[] | null; countyId: string; loggedIn: boolean }) {
  const rows = (await serverApi<JobSeeker[]>("/api/public/job-seekers" + query({ countyId }))) ?? [];
  return (
    <>
      <FilterForm action="/allasok" hidden={{ nezet: "kereses" }}>
        <CountySelect counties={counties} value={countyId} />
      </FilterForm>
      <p className="small muted">
        Gyógyszerészek és szakasszisztensek, akik nyitottak főállásra. Hogy mely adataik látszanak, azt ők maguk állítják be.
        {loggedIn ? "" : " A teljes nevek belépés után láthatók."}
      </p>
      {rows.length ? (
        <div className="grid g2">
          {rows.map((p) => (
            <div key={p.id} className="card lst-card">
              <div className="row between">
                <h3 style={{ margin: 0 }}>{p.name}</h3>
                <Tag kind={p.qualification === "assistant" ? "grey" : undefined}>{QUALIFICATIONS[p.qualification]}</Tag>
              </div>
              {p.bio && <p className="small" style={{ margin: 0 }}>{p.bio}</p>}
              <dl className="kv">
                {p.yearsOfExperience != null && <><dt>Tapasztalat</dt><dd>{p.yearsOfExperience} év</dd></>}
                {p.area && <><dt>Helyettesítési terület</dt><dd>{p.area}</dd></>}
              </dl>
              {(p.phone || p.email || !loggedIn) && <Contact name={null} phone={p.phone} email={p.email} loggedIn={loggedIn} />}
            </div>
          ))}
        </div>
      ) : <div className="card"><div className="empty">Nincs a szűrésnek megfelelő álláskereső.</div></div>}
    </>
  );
}
