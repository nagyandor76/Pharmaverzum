import type { Metadata } from "next";
import { RequireMode } from "@/components/RequireMode";
import { budapestToday } from "@/lib/format";
import { getSession } from "@/lib/server-api";
import { NeedPlanner } from "./NeedPlanner";

export const metadata: Metadata = { title: "Helyettes keresése", robots: { index: false } };

export default async function Page({ searchParams }: PageProps<"/igenyeim">) {
  const session = await getSession();
  if (session?.mode !== "pharmacy") return <RequireMode session={session} mode="pharmacy" title="Helyettes keresése" />;
  const sp = await searchParams;
  const day = typeof sp.nap === "string" ? sp.nap : null;
  const need = typeof sp.igeny === "string" ? Number(sp.igeny) : null;
  return <NeedPlanner today={budapestToday()} initialDay={day} initialNeed={need} />;
}
