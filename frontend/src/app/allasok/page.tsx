import type { Metadata } from "next";
import { SoonPage } from "@/components/ui";

export const metadata: Metadata = {
  title: "Állások",
  description: "Főállású gyógyszerészi állások – gyógyszertárak hirdetései, gyógyszerészek jelentkezései.",
  alternates: { canonical: "/allasok" },
};

export default function Page() {
  return <SoonPage title="Állások" text="Főállású gyógyszerészi állások – gyógyszertárak hirdetései, gyógyszerészek jelentkezései." />;
}
