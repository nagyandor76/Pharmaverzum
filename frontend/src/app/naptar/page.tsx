import type { Metadata } from "next";
import { RequireMode } from "@/components/RequireMode";
import { budapestToday } from "@/lib/format";
import { getSession } from "@/lib/server-api";
import { AvailabilityPlanner } from "./AvailabilityPlanner";

export const metadata: Metadata = { title: "Naptáram", robots: { index: false } };

export default async function Page() {
  const session = await getSession();
  if (session?.mode !== "pharmacist") return <RequireMode session={session} mode="pharmacist" title="Naptáram" />;
  return <AvailabilityPlanner today={budapestToday()} />;
}
