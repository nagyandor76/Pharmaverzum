import Link from "next/link";
import { Icon } from "@/components/Icon";
import { LoginButton } from "@/components/Shell";
import { DotsSvg, Kpi, PageHead, Tag } from "@/components/ui";
import { addDays, budapestToday as today, fmtDate, slotText, SLOTS } from "@/lib/format";
import { getSession, serverApi } from "@/lib/server-api";
import type { BookingItem, CountyCount, ListingCounts, PharmacistCalendar, PharmacyCalendar, Session } from "@/lib/types";

export default async function Home() {
  const session = await getSession();
  if (!session) return <GuestHome />;
  return session.mode === "pharmacy" ? <PharmacyHome session={session} /> : <PharmacistHome session={session} />;
}

async function GuestHome() {
  const [mapRows, counts] = await Promise.all([
    serverApi<CountyCount[]>("/api/public/locum-map"),
    serverApi<ListingCounts>("/api/public/listing-counts"),
  ]);
  const map = mapRows ?? [];
  const counties = map.filter((c) => c.locums > 0).length;
  return (
    <>
      <div className="hero">
        <DotsSvg />
        <h1>Helyettesítés, állás és patika-adásvétel egy helyen</h1>
        <p>
          A Pharmaverzum összeköti a gyógyszertárakat és a gyógyszerészeket. A gyógyszerészek megadják, hol és mikor
          vállalnak helyettesítést, a patikák pedig naptárban látják a környék szabad gyógyszerészeit.
        </p>
        <div className="rolecards">
          <div className="rolecard">
            <div className="role-ic"><Icon name="medic" size={48} /></div>
            <h3>Gyógyszerészeknek</h3>
            <ul>
              <li>Terület kijelölése térképen, szabad idő a naptárban</li>
              <li>Foglalási kérések elfogadása vagy elutasítása</li>
              <li>Pontok és értékelések a toplistán</li>
            </ul>
            <LoginButton mode="pharmacist">Belépés gyógyszerészként</LoginButton>
          </div>
          <div className="rolecard">
            <div className="role-ic"><Icon name="pharmacy" size={48} /></div>
            <h3>Gyógyszertáraknak</h3>
            <ul>
              <li>Helyettes keresése naptárból, a környék szabad gyógyszerészei között</li>
              <li>Foglalási kérés egy kattintással, visszaigazolás e-mailben</li>
              <li>Értékelések és toplista a megbízható helyettesekhez</li>
            </ul>
            <LoginButton mode="pharmacy">Belépés gyógyszertárként</LoginButton>
          </div>
        </div>
      </div>
      <div className="feat">
        <div className="card">
          <h3><Icon name="cal" /> Helyettesítés</h3>
          <p className="muted small">Helyettes gyógyszerészek {counties} megyében, megyénként kereshetően.</p>
          <Link href="/helyettesites">Térkép megnyitása</Link>
        </div>
        <div className="card">
          <h3><Icon name="brief" /> Állások</h3>
          <p className="muted small">{counts?.jobs ?? 0} aktív álláshirdetés, főállású gyógyszerészi munkahelyek.</p>
          <Link href="/allasok">Állások</Link>
        </div>
        <div className="card">
          <h3><Icon name="shop" /> Eladó patikák</h3>
          <p className="muted small">{counts?.sales ?? 0} eladó gyógyszertár, névvel vagy anonim módon.</p>
          <Link href="/elado-patikak">Hirdetések</Link>
        </div>
        <div className="card">
          <h3><Icon name="tag" /> Apróhirdetések</h3>
          <p className="muted small">{counts?.ads ?? 0} hirdetés: bútor, eszköz, szolgáltatás – belépés nélkül is böngészhető.</p>
          <Link href="/aprohirdetesek">Apróhirdetések</Link>
        </div>
      </div>
    </>
  );
}

async function PharmacyHome({ session }: { session: Session }) {
  const [cal, items] = await Promise.all([
    serverApi<PharmacyCalendar>(`/api/pharmacy/calendar?from=${today()}&to=${addDays(today(), 60)}`),
    serverApi<BookingItem[]>("/api/bookings"),
  ]);
  const needs = cal?.needs ?? [];
  const open = needs.filter((n) => n.status === "open");
  const pending = needs.filter((n) => n.status === "pending");
  const upcoming = (items ?? []).filter((x) => x.state === "booking_upcoming").sort((a, b) => a.day.localeCompare(b.day));
  const toReview = (items ?? []).filter((x) => x.canReview);
  const counts = new Map((cal?.availableLocums ?? []).map((d) => [d.day, d.available]));

  return (
    <>
      <PageHead title={`Jó napot, ${session.displayName}!`} actions={
        <Link className="btn" href="/igenyeim"><Icon name="plus" /> Helyettest keresek</Link>
      } />
      <div className="grid g4">
        <Kpi value={open.length} label="nyitott igény" />
        <Kpi value={pending.length} label="függő foglalási kérés" />
        <Kpi value={upcoming.length} label="közelgő visszaigazolt foglalás" />
        <Kpi value={toReview.length} label="értékelésre vár" />
      </div>
      <div className="grid g2" style={{ marginTop: 14 }}>
        <div className="card">
          <h2>Teendők</h2>
          <div className="list">
            {pending.map((n) => (
              <div className="li" key={n.id}>
                <Tag kind="warn">Függő</Tag>
                <div className="grow">{fmtDate(n.day)} · {SLOTS[n.slotType].label} – kérés: <b>{n.pharmacistName}</b></div>
                <Link className="btn sec sm" href={`/igenyeim?nap=${n.day}&igeny=${n.id}`}>Megnyitás</Link>
              </div>
            ))}
            {open.map((n) => (
              <div className="li" key={n.id}>
                <Tag>Nyitott</Tag>
                <div className="grow">{fmtDate(n.day)} · {SLOTS[n.slotType].label} – {counts.get(n.day) ?? 0} szabad helyettes a területén</div>
                <Link className="btn sec sm" href={`/igenyeim?nap=${n.day}&igeny=${n.id}`}>Helyettesek</Link>
              </div>
            ))}
            {toReview.map((x) => (
              <div className="li" key={x.requestId}>
                <Tag kind="green">Értékelés</Tag>
                <div className="grow">{fmtDate(x.day)} – {x.pharmacistName}</div>
                <Link className="btn sec sm" href="/foglalasok?tab=teljesitett">Értékelem</Link>
              </div>
            ))}
            {!pending.length && !open.length && !toReview.length && <div className="empty">Nincs teendő.</div>}
          </div>
        </div>
        <div className="card">
          <h2>Közelgő helyettesítések</h2>
          {upcoming.length ? (
            <div className="list">
              {upcoming.map((b) => (
                <div className="li" key={b.bookingId}>
                  <span className="avatar">{b.pharmacistName.replace("Dr. ", "").slice(0, 1)}</span>
                  <div className="grow">
                    <b>{b.pharmacistName}</b>
                    <div className="small muted">{fmtDate(b.day)} · {slotText(b)}</div>
                  </div>
                  <Tag kind="green">Visszaigazolva</Tag>
                </div>
              ))}
            </div>
          ) : <div className="empty">Nincs közelgő foglalás.</div>}
        </div>
      </div>
    </>
  );
}

async function PharmacistHome({ session }: { session: Session }) {
  const [cal, items] = await Promise.all([
    serverApi<PharmacistCalendar>(`/api/pharmacist/calendar?from=${today()}&to=${addDays(today(), 30)}`),
    serverApi<BookingItem[]>("/api/bookings"),
  ]);
  const pending = (items ?? []).filter((x) => x.state === "request_pending");
  const upcoming = (items ?? []).filter((x) => x.state === "booking_upcoming").sort((a, b) => a.day.localeCompare(b.day));
  const toReview = (items ?? []).filter((x) => x.canReview);
  const freeDays = new Set((cal?.availability ?? []).map((a) => a.day)).size;

  return (
    <>
      <PageHead title={`Jó napot, ${session.displayName}!`} actions={
        <Link className="btn" href="/naptar"><Icon name="cal" /> Naptár szerkesztése</Link>
      } />
      <div className="grid g4">
        <Kpi value={pending.length} label="függő foglalási kérés" />
        <Kpi value={upcoming.length} label="közelgő foglalás" />
        <Kpi value={freeDays} label="szabad nap a következő 30 napban" />
        <Kpi value={toReview.length} label="értékelésre vár" />
      </div>
      <div className="grid g2" style={{ marginTop: 14 }}>
        <div className="card">
          <h2>Teendők</h2>
          <div className="list">
            {pending.map((x) => (
              <div className="li" key={x.requestId}>
                <Tag kind="warn">Kérés</Tag>
                <div className="grow"><b>{x.pharmacyName}</b> · {fmtDate(x.day)} · {slotText(x)}</div>
                <Link className="btn sec sm" href="/foglalasok">Válaszolok</Link>
              </div>
            ))}
            {toReview.map((x) => (
              <div className="li" key={x.requestId}>
                <Tag kind="green">Értékelés</Tag>
                <div className="grow">{fmtDate(x.day)} – {x.pharmacyName}</div>
                <Link className="btn sec sm" href="/foglalasok?tab=teljesitett">Értékelem</Link>
              </div>
            ))}
            {freeDays === 0 && (
              <div className="li">
                <Tag>Naptár</Tag>
                <div className="grow">A következő 30 napra nincs megadott szabad ideje.</div>
                <Link className="btn sec sm" href="/naptar">Megadom</Link>
              </div>
            )}
            {!pending.length && !toReview.length && freeDays > 0 && <div className="empty">Nincs teendő.</div>}
          </div>
        </div>
        <div className="card">
          <h2>Közelgő helyettesítések</h2>
          {upcoming.length ? (
            <div className="list">
              {upcoming.map((b) => (
                <div className="li" key={b.bookingId}>
                  <div className="grow">
                    <b>{b.pharmacyName}</b>
                    <div className="small muted">{fmtDate(b.day)} · {slotText(b)}</div>
                  </div>
                  <Tag kind="green">Visszaigazolva</Tag>
                </div>
              ))}
            </div>
          ) : <div className="empty">Nincs közelgő foglalás.</div>}
        </div>
      </div>
    </>
  );
}
