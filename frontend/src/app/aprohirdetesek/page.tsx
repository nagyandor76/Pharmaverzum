import type { Metadata } from "next";
import { SoonPage } from "@/components/ui";

export const metadata: Metadata = {
  title: "Apróhirdetések",
  description: "Patikabútor, eszköz, szolgáltatás – belépés nélkül is böngészhető.",
  alternates: { canonical: "/aprohirdetesek" },
};

export default function Page() {
  return <SoonPage title="Apróhirdetések" text="Patikabútor, eszköz, szolgáltatás – belépés nélkül is böngészhető." />;
}
