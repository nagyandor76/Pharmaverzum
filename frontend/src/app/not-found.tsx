import Link from "next/link";
import { PageHead } from "@/components/ui";

export default function NotFound() {
  return (
    <>
      <PageHead title="Az oldal nem található" />
      <div className="card"><p>A keresett oldal nem létezik vagy már nem elérhető.</p><Link href="/">Vissza a kezdőlapra</Link></div>
    </>
  );
}
