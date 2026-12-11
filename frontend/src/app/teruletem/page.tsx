import type { Metadata } from "next";
import { RequireMode } from "@/components/RequireMode";
import { getSession, serverApi } from "@/lib/server-api";
import type { AreaItem, County } from "@/lib/types";
import { AreaEditor } from "./AreaEditor";

export const metadata: Metadata = { title: "Területem", robots: { index: false } };

export default async function Page() {
  const session = await getSession();
  if (session?.mode !== "pharmacist") return <RequireMode session={session} mode="pharmacist" title="Területem" />;
  const [counties, area] = await Promise.all([
    serverApi<County[]>("/api/ref/counties"),
    serverApi<AreaItem[]>("/api/pharmacist/area"),
  ]);
  return <AreaEditor counties={counties ?? []} initial={area ?? []} />;
}
