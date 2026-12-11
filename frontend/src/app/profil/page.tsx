import type { Metadata } from "next";
import { RequireMode } from "@/components/RequireMode";
import { getSession, serverApi } from "@/lib/server-api";
import type { PharmacistProfile, PharmacyProfile } from "@/lib/types";
import { PharmacistProfileForm, PharmacyProfileForm } from "./ProfileForms";

export const metadata: Metadata = { title: "Profilom", robots: { index: false } };

export default async function Page() {
  const session = await getSession();
  if (!session) return <RequireMode session={null} mode="pharmacist" title="Profilom" />;
  if (session.mode === "pharmacist") {
    const p = await serverApi<PharmacistProfile>("/api/pharmacist/profile");
    return p ? <PharmacistProfileForm initial={p} /> : null;
  }
  const p = await serverApi<PharmacyProfile>("/api/pharmacy/profile");
  return p ? <PharmacyProfileForm initial={p} /> : null;
}
