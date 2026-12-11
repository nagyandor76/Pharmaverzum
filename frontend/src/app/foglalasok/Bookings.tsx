"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Stars } from "@/components/Stars";
import { PageHead, Tag } from "@/components/ui";
import { api } from "@/lib/client-api";
import { ago, fmtDate, ITEM_STATE, slotText } from "@/lib/format";
import type { BookingItem, Mode } from "@/lib/types";
import { useAction } from "@/lib/useAction";
import { useApi } from "@/lib/useApi";

type Tab = { key: string; label: string; filter: (x: BookingItem) => boolean };

const TABS: Record<Mode, Tab[]> = {
  pharmacy: [
    { key: "kozelgo", label: "Közelgő", filter: (x) => x.state === "booking_upcoming" },
    { key: "keresek", label: "Elküldött kérések", filter: (x) => x.state.startsWith("request_") },
    { key: "teljesitett", label: "Teljesített", filter: (x) => x.state === "booking_completed" },
    { key: "lemondott", label: "Lemondott", filter: (x) => x.state === "booking_cancelled" },
  ],
  pharmacist: [
    { key: "fuggo", label: "Függő", filter: (x) => x.state === "request_pending" },
    { key: "kozelgo", label: "Közelgő", filter: (x) => x.state === "booking_upcoming" },
    { key: "teljesitett", label: "Teljesített", filter: (x) => x.state === "booking_completed" },
    { key: "osszes", label: "Összes kérés", filter: () => true },
  ],
};

export function Bookings({ mode, initialTab }: { mode: Mode; initialTab: string | null }) {
  const router = useRouter();
  const tabs = TABS[mode];
  const [tab, setTab] = useState(tabs.find((t) => t.key === initialTab)?.key ?? tabs[0].key);
  const { data, reload } = useApi<BookingItem[]>("/api/bookings");
  const [reviewing, setReviewing] = useState<BookingItem | null>(null);
  const items = data ?? [];
  const cur = tabs.find((t) => t.key === tab)!;
  const list = items.filter(cur.filter).sort((a, b) =>
    tab === "kozelgo" || tab === "fuggo" ? a.day.localeCompare(b.day) : b.day.localeCompare(a.day));
  const changed = async () => { await reload(); router.refresh(); };

  return (
    <>
      <PageHead title="Kérések és foglalások">
        {mode === "pharmacy"
          ? "A helyettesítések teljes története. Teljesítés után 14 napig értékelheti a helyettest – ez a toplistán is megjelenik."
          : "Foglalási kérést mindig egy patika küld Önnek; Ön elfogadja vagy elutasítja. Elfogadáskor az ütköző kérései automatikusan elutasításra kerülnek."}
      </PageHead>
      <div className="card">
        <div className="tabs" role="tablist">
          {tabs.map((t) => (
            <button key={t.key} role="tab" aria-selected={tab === t.key} className={tab === t.key ? "on" : ""} onClick={() => setTab(t.key)}>
              {t.label} ({items.filter(t.filter).length})
            </button>
          ))}
        </div>
        {data == null ? <div className="empty">Betöltés…</div>
          : list.length ? <div className="list">{list.map((x) => <Row key={x.requestId} x={x} mode={mode} onChanged={changed} onReview={setReviewing} />)}</div>
          : <div className="empty">Nincs megjeleníthető tétel.</div>}
      </div>
      {reviewing && <ReviewModal item={reviewing} mode={mode} onClose={() => setReviewing(null)} onDone={async () => { setReviewing(null); await changed(); }} />}
    </>
  );
}

function Row({ x, mode, onChanged, onReview }: { x: BookingItem; mode: Mode; onChanged: () => Promise<void>; onReview: (x: BookingItem) => void }) {
  const { busy, error, run } = useAction();
  const other = mode === "pharmacy"
    ? { id: x.pharmacistId, name: x.pharmacistName, phone: x.pharmacistPhone }
    : { id: x.pharmacyId, name: x.pharmacyName, phone: x.pharmacyPhone };
  const st = ITEM_STATE[x.state];
  const post = (url: string) => run(() => api(url, { method: "POST" }), onChanged);
  const cancelledText = x.cancelledBy ? ` (${x.cancelledBy === mode ? "Ön mondta le" : "a másik fél mondta le"})` : "";

  return (
    <div className="li" style={{ alignItems: "flex-start", flexWrap: "wrap" }}>
      <div className="grow">
        <div className="row" style={{ gap: 8 }}>
          <b>{fmtDate(x.day)}</b><span>{slotText(x)}</span>
          <Tag kind={st.tag}>{st.label}{x.state === "booking_cancelled" ? cancelledText : ""}</Tag>
          {x.hasConflict && x.state === "request_pending" && <Tag kind="red">Ütközik egy visszaigazolt foglalással</Tag>}
        </div>
        <div className="small" style={{ marginTop: 2 }}>
          {mode === "pharmacy" ? "Helyettes: " : "Gyógyszertár: "}
          {mode === "pharmacy" ? <Link href={`/helyettesek/${other.id}`}>{other.name}</Link> : <b>{other.name}</b>}
          {other.phone && <> · <Icon name="phone" size={13} /> {other.phone}</>}
          <span className="muted"> · kérés {ago(x.createdAt)}</span>
        </div>
        {x.note && <div className="small muted" style={{ marginTop: 2 }}>Megjegyzés: „{x.note}”</div>}
        {x.myReviewStars != null && <div className="small" style={{ marginTop: 2 }}>Az Ön értékelése: <Stars avg={x.myReviewStars} /></div>}
        {error && <div className="note warn" role="alert" style={{ marginTop: 6 }}>{error}</div>}
      </div>
      <div className="row">
        {mode === "pharmacist" && x.state === "request_pending" && (
          <>
            <button className="btn green sm" disabled={busy || x.hasConflict} onClick={() => post(`/api/bookings/requests/${x.requestId}/accept`)}>Elfogadom</button>
            <button className="btn danger sm" disabled={busy} onClick={() => post(`/api/bookings/requests/${x.requestId}/decline`)}>Elutasítom</button>
          </>
        )}
        {mode === "pharmacy" && x.state === "request_pending" && (
          <button className="btn danger sm" disabled={busy} onClick={() => post(`/api/pharmacy/requests/${x.requestId}/withdraw`)}>Visszavonás</button>
        )}
        {x.state === "booking_upcoming" && (
          <button className="btn danger sm" disabled={busy}
            onClick={() => confirm("Biztosan lemondja a foglalást? A másik felet értesítjük.") && post(`/api/bookings/${x.bookingId}/cancel`)}>
            Lemondás
          </button>
        )}
        {x.canReview && <button className="btn green sm" onClick={() => onReview(x)}>Értékelés</button>}
        {x.bookingId && (
          <Link className="btn ghost sm" href={`/uzenetek?partner=${other.id}&foglalas=${x.bookingId}&nev=${encodeURIComponent(other.name)}`}>Üzenet</Link>
        )}
      </div>
    </div>
  );
}

function ReviewModal({ item, mode, onClose, onDone }: { item: BookingItem; mode: Mode; onClose: () => void; onDone: () => Promise<void> }) {
  const [stars, setStars] = useState(5);
  const [text, setText] = useState("");
  const { busy, error, run } = useAction();
  const whom = mode === "pharmacy" ? item.pharmacistName : item.pharmacyName;
  return (
    <div className="modal-bg" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="rv-title">
        <form className="form" onSubmit={(e) => {
          e.preventDefault();
          run(() => api(`/api/bookings/${item.bookingId}/review`, { body: { stars, text: text.trim() || null } }), onDone);
        }}>
          <div className="mh">
            <h2 id="rv-title" style={{ margin: 0 }}>Értékelés: {whom}</h2>
            <button type="button" className="btn ghost sm" onClick={onClose} aria-label="Bezárás">✕</button>
          </div>
          <p className="small muted">{fmtDate(item.day)} · {slotText(item)}. Az értékelés utólag nem módosítható.</p>
          <div className="field">
            <span className="lab">Csillagok</span>
            <div className="seg" role="radiogroup">
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n}><input type="radio" name="stars" checked={stars === n} onChange={() => setStars(n)} />{"★".repeat(n)}</label>
              ))}
            </div>
          </div>
          <div className="field">
            <label className="lab" htmlFor="rv-text">Szöveges értékelés (opcionális)</label>
            <textarea id="rv-text" rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          {error && <div className="note warn" role="alert">{error}</div>}
          <div className="mf">
            <button type="button" className="btn ghost" onClick={onClose}>Mégse</button>
            <button type="submit" className="btn" disabled={busy}>Értékelés elküldése</button>
          </div>
        </form>
      </div>
    </div>
  );
}
