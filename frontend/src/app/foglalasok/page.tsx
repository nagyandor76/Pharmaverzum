import type { Metadata } from "next";
import { RequireMode } from "@/components/RequireMode";
import { getSession } from "@/lib/server-api";
import { Bookings } from "./Bookings";

export const metadata: Metadata = { title: "Kérések és foglalások", robots: { index: false } };

export default async function Page({ searchParams }: PageProps<"/foglalasok">) {
  const session = await getSession();
  if (!session) return <RequireMode session={null} mode="pharmacy" title="Kérések és foglalások" />;
  const sp = await searchParams;
  return <Bookings mode={session.mode} initialTab={typeof sp.tab === "string" ? sp.tab : null} />;
}
