import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Contact, excerpt } from "@/components/listings";
import { PageHead, Tag } from "@/components/ui";
import { fmtDate, JOB_TITLES } from "@/lib/format";
import { getSession, serverApi } from "@/lib/server-api";
import type { JobPosting } from "@/lib/types";

const load = cache(async (id: string) => (/^\d+$/.test(id) ? serverApi<JobPosting>(`/api/public/jobs/${id}`) : null));

export async function generateMetadata({ params }: PageProps<"/allasok/[id]">): Promise<Metadata> {
  const j = await load((await params).id);
  if (!j) return { title: "Álláshirdetés" };
  return {
    title: `${JOB_TITLES[j.jobTitle] ?? j.jobTitle} – ${j.pharmacyName}, ${j.place}`,
    description: excerpt(j.description, 155),
    alternates: { canonical: `/allasok/${j.id}` },
  };
}

export default async function Page({ params }: PageProps<"/allasok/[id]">) {
  const [j, session] = await Promise.all([load((await params).id), getSession()]);
  if (!j) notFound();

  return (
    <>
      <p className="small"><Link href="/allasok">← Vissza az állásokhoz</Link></p>
      <PageHead title={JOB_TITLES[j.jobTitle] ?? j.jobTitle}>{j.pharmacyName} · {j.place}</PageHead>
      <div className="grid g2">
        <div className="card">
          <h2>Az állásról</h2>
          <p style={{ whiteSpace: "pre-line" }}>{j.description}</p>
        </div>
        <div className="card">
          <h2>Adatok</h2>
          <div className="row" style={{ marginBottom: 8 }}><Tag>{j.weeklyHours} óra/hét</Tag></div>
          <dl className="kv">
            <dt>Gyógyszertár</dt><dd>{j.pharmacyName}</dd>
            <dt>Hely</dt><dd>{j.place}</dd>
            <dt>Bér</dt><dd>{j.salaryText || "Megegyezés szerint"}</dd>
            <dt>Kezdés</dt><dd>{fmtDate(j.startDate, false)}</dd>
            <dt>Feladva</dt><dd>{fmtDate(j.publishedAt, false)}</dd>
          </dl>
          <h3 style={{ marginTop: 14 }}>Kapcsolat</h3>
          <Contact name={j.pharmacyName} phone={j.phone} email={j.email} loggedIn={!!session} />
        </div>
      </div>
    </>
  );
}
