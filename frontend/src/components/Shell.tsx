"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { api } from "@/lib/client-api";
import { ago, initials } from "@/lib/format";
import type { Mode, Notifications, Session } from "@/lib/types";
import { Icon } from "./Icon";

type NavItem = { href: string; label: string; icon: string; count?: number } | { sec: string };

/** Q8: a belépett felület ugyanaz a menü, mint a vendégé, kiegészítve a „Saját” szakasszal. */
function navFor(session: Session | null, counts: ShellCounts): NavItem[] {
  const common: NavItem[] = [
    { href: "/", label: "Kezdőlap", icon: "home" },
    { sec: "Piactér" },
    { href: "/helyettesites", label: "Helyettesítés", icon: "users" },
    { href: "/allasok", label: "Állások", icon: "brief" },
    { href: "/elado-patikak", label: "Eladó patikák", icon: "shop" },
    { href: "/aprohirdetesek", label: "Apróhirdetések", icon: "tag" },
    { href: "/toplista", label: "Toplista", icon: "trophy" },
  ];
  if (!session) return common;
  const own: NavItem[] = session.mode === "pharmacy"
    ? [
        { href: "/igenyeim", label: "Helyettes keresése", icon: "cal" },
        { href: "/foglalasok", label: "Kérések és foglalások", icon: "inbox", count: counts.bookings },
      ]
    : [
        { href: "/naptar", label: "Naptáram", icon: "cal" },
        { href: "/teruletem", label: "Területem", icon: "map" },
        { href: "/foglalasok", label: "Kérések és foglalások", icon: "inbox", count: counts.bookings },
      ];
  return [
    ...common,
    { sec: "Saját" },
    ...own,
    { href: "/uzenetek", label: "Üzenetek", icon: "chat", count: counts.messages },
    { href: "/profil", label: "Profilom", icon: "user" },
  ];
}

export type ShellCounts = { bookings: number; messages: number };

const ShellCtx = createContext<{ session: Session | null; openLogin: (m: Mode) => void }>({
  session: null,
  openLogin: () => {},
});
export const useShell = () => useContext(ShellCtx);

export function Shell({ session, counts, notifications, children }: {
  session: Session | null;
  counts: ShellCounts;
  notifications: Notifications | null;
  children: React.ReactNode;
}) {
  const [login, setLogin] = useState<Mode | null>(null);
  const pathname = usePathname();
  const nav = navFor(session, counts);
  const isOn = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));
  const router = useRouter();

  return (
    <ShellCtx.Provider value={{ session, openLogin: setLogin }}>
      <Header session={session} notifications={notifications} onLogin={setLogin} />
      <div className="shell">
        <nav className="side" aria-label="Főmenü">
          {nav.map((x, i) =>
            "sec" in x ? (
              <div className="sec" key={i}>{x.sec}</div>
            ) : (
              <Link key={x.href} href={x.href} className={isOn(x.href) ? "on" : ""}>
                <Icon name={x.icon} />
                <span>{x.label}</span>
                {x.count ? <span className="cnt">{x.count}</span> : null}
              </Link>
            ),
          )}
        </nav>
        <div>
          <div className="mobnav">
            <label className="lab" htmlFor="mobnav">Menü</label>
            <select id="mobnav" value={nav.find((x) => "href" in x && isOn(x.href)) ? (nav.find((x) => "href" in x && isOn(x.href)) as { href: string }).href : "/"}
              onChange={(e) => router.push(e.target.value)}>
              {nav.filter((x): x is Extract<NavItem, { href: string }> => "href" in x).map((x) => (
                <option key={x.href} value={x.href}>{x.label}</option>
              ))}
            </select>
          </div>
          <main id="main">
            {children}
            <div className="foot">
              <span>Pharmaverzum · A Hungaropharma szolgáltatása · Demó, kitalált adatokkal</span>
            </div>
          </main>
        </div>
      </div>
      {login && <LoginModal mode={login} onClose={() => setLogin(null)} />}
    </ShellCtx.Provider>
  );
}

function Header({ session, notifications, onLogin }: {
  session: Session | null;
  notifications: Notifications | null;
  onLogin: (m: Mode) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (panel.current && !panel.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  async function logout() {
    await api("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }
  async function readAll() {
    await api("/api/notifications/read", { method: "POST" });
    router.refresh();
  }

  const unread = notifications?.unread ?? 0;
  return (
    <>
      <header className="top">
        <Link className="brand" href="/" aria-label="Pharmaverzum – kezdőlap">
          <Image src="/logo.png" alt="Hungaropharma" width={120} height={30} priority style={{ width: "auto" }} />
          <span className="prod">Pharmaverzum</span>
        </Link>
        <span className="sp" />
        {!session ? (
          <>
            <button className="btn sec sm" onClick={() => onLogin("pharmacist")}>Belépés gyógyszerészként</button>
            <button className="btn sm" onClick={() => onLogin("pharmacy")}>Belépés gyógyszertárként</button>
          </>
        ) : (
          <>
            <span className="rolepill">{session.mode === "pharmacy" ? "Gyógyszertár" : "Gyógyszerész"}</span>
            <button className="iconbtn" aria-label="Értesítések" aria-expanded={open} onClick={() => setOpen(!open)}>
              <Icon name="bell" />
              {unread ? <span className="badge">{unread}</span> : null}
            </button>
            <Link className="who" href="/profil" style={{ textDecoration: "none" }}>
              <span className="avatar">{initials(session.displayName)}</span>
              <span className="nm">{session.displayName}</span>
            </Link>
            <button className="iconbtn" title="Kilépés" aria-label="Kilépés" onClick={logout}><Icon name="logout" /></button>
          </>
        )}
      </header>
      {open && session && (
        <div className="notifs" role="dialog" aria-label="Értesítések" ref={panel}>
          <div className="row between" style={{ padding: "10px 14px", borderBottom: "1px solid var(--line)" }}>
            <b>Értesítések</b>
            <button className="btn ghost sm" onClick={readAll} disabled={!unread}>Mind olvasott</button>
          </div>
          {notifications?.items.length ? (
            notifications.items.map((n) => (
              <div key={n.id} className={"n" + (n.read ? "" : " unread")}
                onClick={() => { setOpen(false); if (n.linkPath) router.push(n.linkPath); }}>
                {n.text}
                <div className="tiny muted">{ago(n.createdAt)}</div>
              </div>
            ))
          ) : (
            <div className="empty">Nincs értesítés.</div>
          )}
          <div className="tiny muted" style={{ padding: "10px 14px" }}>
            A foglalással kapcsolatos értesítések e-mailben is megérkeznek.
          </div>
        </div>
      )}
    </>
  );
}

const DEMO_USERS: Record<Mode, string[]> = {
  pharmacy: ["szentanna", "kigyo", "aranyeso"],
  pharmacist: ["kovacs.eszter", "szabo.peter", "farkas.lilla"],
};

function LoginModal({ mode, onClose }: { mode: Mode; onClose: () => void }) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth/login", { body: { username, mode } });
      onClose();
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-bg" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="login-title">
        <form onSubmit={submit} className="form">
          <div className="mh">
            <h2 id="login-title" style={{ margin: 0 }}>
              {mode === "pharmacy" ? "Belépés gyógyszertárként" : "Belépés gyógyszerész / szakasszisztens számára"}
            </h2>
            <button type="button" className="btn ghost sm" onClick={onClose} aria-label="Bezárás">✕</button>
          </div>
          <div className="field">
            <label className="lab" htmlFor="login-user">Felhasználónév</label>
            <input id="login-user" autoFocus autoComplete="username" value={username}
              onChange={(e) => setUsername(e.target.value)} required />
          </div>
          {error && <div className="note warn" role="alert">{error}</div>}
          <p className="tiny muted" style={{ marginTop: 10 }}>
            Demó felhasználók:{" "}
            {DEMO_USERS[mode].map((u, i) => (
              <span key={u}>
                {i > 0 && ", "}
                <button type="button" className="linkbtn" onClick={() => setUsername(u)}>{u}</button>
              </span>
            ))}
          </p>
          <div className="mf">
            <button type="button" className="btn ghost" onClick={onClose}>Mégse</button>
            <button type="submit" className="btn" disabled={busy || !username.trim()}>Belépés</button>
          </div>
        </form>
      </div>
    </div>
  );
}

/** Belépésgomb a tartalomban (pl. a kezdőlap szerepkártyáin). */
export function LoginButton({ mode, className, children }: { mode: Mode; className?: string; children: React.ReactNode }) {
  const { openLogin } = useShell();
  return <button className={className ?? "btn"} onClick={() => openLogin(mode)}>{children}</button>;
}
