import type { Metadata } from "next";
import { RequireMode } from "@/components/RequireMode";
import { getSession } from "@/lib/server-api";
import { Messages } from "./Messages";

export const metadata: Metadata = { title: "Üzenetek", robots: { index: false } };

export default async function Page({ searchParams }: PageProps<"/uzenetek">) {
  const session = await getSession();
  if (!session) return <RequireMode session={null} mode="pharmacy" title="Üzenetek" />;
  const sp = await searchParams;
  const num = (v: unknown) => (typeof v === "string" && /^\d+$/.test(v) ? Number(v) : null);
  return (
    <Messages mode={session.mode} partner={num(sp.partner)} booking={num(sp.foglalas)}
      partnerName={typeof sp.nev === "string" ? sp.nev : null} />
  );
}
