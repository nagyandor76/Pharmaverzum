import type { Metadata } from "next";
import { SoonPage } from "@/components/ui";

export const metadata: Metadata = {
  title: "Eladó patikák",
  description: "Eladó vagy kiadó gyógyszertárak, névvel vagy anonim módon.",
  alternates: { canonical: "/elado-patikak" },
};

export default function Page() {
  return <SoonPage title="Eladó patikák" text="Eladó vagy kiadó gyógyszertárak, névvel vagy anonim módon." />;
}
