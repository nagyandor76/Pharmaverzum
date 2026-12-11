import { LoginButton } from "./Shell";
import { PageHead } from "./ui";
import type { Mode, Session } from "@/lib/types";

/** Belépést igénylő oldal vendégnek vagy rossz módban. */
export function RequireMode({ session, mode, title }: { session: Session | null; mode: Mode; title: string }) {
  const who = mode === "pharmacy" ? "gyógyszertárként" : "gyógyszerészként";
  return (
    <>
      <PageHead title={title} />
      <div className="card">
        <p>Ez az oldal csak {who} belépve érhető el.</p>
        {!session && <LoginButton mode={mode}>Belépés {who}</LoginButton>}
      </div>
    </>
  );
}
