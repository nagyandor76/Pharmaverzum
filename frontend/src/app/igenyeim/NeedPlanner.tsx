"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { MonthCalendar, MonthNav, monthRange, useHolidays } from "@/components/MonthCalendar";
import { Stars } from "@/components/Stars";
import { SlotFields } from "@/components/SlotFields";
import { PageHead, Tag } from "@/components/ui";
import { api } from "@/lib/client-api";
import { EMPLOYMENT, fmtDate, hm, huf, initials, NEED_STATUS, SLOTS, slotText } from "@/lib/format";
import type { Candidate, Need, PharmacyCalendar, SlotType } from "@/lib/types";
import { useAction } from "@/lib/useAction";
import { useApi } from "@/lib/useApi";

const HORIZON_MONTHS = 3;

export function NeedPlanner({ today, initialDay, initialNeed }: { today: string; initialDay: string | null; initialNeed: number | null }) {
  const router = useRouter();
  const [month, setMonth] = useState((initialDay ?? today).slice(0, 7));
  const [day, setDay] = useState<string | null>(initialDay);
  const [selNeed, setSelNeed] = useState<number | "new" | null>(initialNeed);
  const { from, to } = monthRange(month);
  const { data: cal, reload: load } = useApi<PharmacyCalendar>(`/api/pharmacy/calendar?from=${from}&to=${to}`);
  const holidays = useHolidays(from, to);
  const minMonth = today.slice(0, 7);
  const maxMonth = cal?.horizonEnd.slice(0, 7) ?? addMonths(minMonth, HORIZON_MONTHS);


  const needsOn = (d: string) => (cal?.needs ?? []).filter((n) => n.day === d);
  const counts = new Map((cal?.availableLocums ?? []).map((c) => [c.day, c.available]));

  const afterChange = async () => { await load(); router.refresh(); };

  function pick(d: string) {
    setDay(d);
    const ns = needsOn(d);
    setSelNeed(ns.length ? ns[0].id : d >= today ? "new" : null);
  }

  const cell = (d: string) => (
    <>
      {needsOn(d).map((n) => {
        const cls = n.status === "booked" ? "c-book" : n.status === "pending" ? "c-pend" : "c-need";
        const who = n.status === "booked" ? "✓ " + (n.pharmacistName ?? "").replace("Dr. ", "").split(" ")[0]
          : n.status === "pending" ? "kérés" : n.status === "unfilled" ? "betöltetlen" : "igény";
        return <span key={n.id} className={"chip " + cls} title={`${slotText(n)} – ${NEED_STATUS[n.status].label}`}>{SLOTS[n.slotType].short} {who}</span>;
      })}
      {d >= today && counts.get(d) ? <span className="chip c-cnt" title="szabad helyettes a területén">{counts.get(d)} szabad</span> : null}
    </>
  );

  const ns = day ? needsOn(day) : [];
  const sel = ns.find((n) => n.id === selNeed);

  return (
    <>
      <PageHead title="Helyettes keresése">
        Kattintson egy napra, rögzítse az igényét, és válasszon a területén szabad helyettesek közül. Egy igényhez
        egyszerre egy foglalási kérés küldhető.
      </PageHead>
      <div className="split">
        <div className="card">
          <MonthNav month={month} min={minMonth} max={maxMonth} onChange={setMonth} />
          <MonthCalendar month={month} today={today} selected={day} holidays={holidays} onPick={pick} cell={cell} />
          <div className="legend">
            <span><i className="c-cnt" style={{ border: "1px solid var(--sky-2)" }} />szabad helyettesek a területén</span>
            <span><i style={{ border: "1px dashed var(--navy)" }} />nyitott igény</span>
            <span><i style={{ background: "var(--warn-bg)", border: "1px solid #f6d9a8" }} />függő kérés</span>
            <span><i style={{ background: "#ecf8e6", border: "1px solid #cdebbd" }} />visszaigazolt foglalás</span>
          </div>
        </div>
        <div className="sticky">
          <div className="card">
            {!day ? (
              <>
                <h2>Válasszon napot</h2>
                <p className="muted">
                  A naptárban látja, hány helyettes szabad az egyes napokon a patikája környékén. Kattintson egy napra
                  az igény rögzítéséhez.
                </p>
              </>
            ) : (
              <>
                <div className="row between">
                  <h2 style={{ margin: 0 }}>{fmtDate(day)}</h2>
                  {holidays.has(day) && <Tag kind="red">{holidays.get(day)}</Tag>}
                </div>
                {day < today && <p className="muted" style={{ marginTop: 10 }}>Múltbeli nap – új igény nem rögzíthető.</p>}
                {(ns.length > 0) && (
                  <div className="tabs" style={{ marginTop: 12 }}>
                    {ns.map((n) => (
                      <button key={n.id} className={selNeed === n.id ? "on" : ""} onClick={() => setSelNeed(n.id)}>
                        {SLOTS[n.slotType].label} {hm(n.startTime)}–{hm(n.endTime)}
                      </button>
                    ))}
                    {day >= today && (
                      <button className={selNeed === "new" ? "on" : ""} onClick={() => setSelNeed("new")}>+ Új igény</button>
                    )}
                  </div>
                )}
                {selNeed === "new" && day >= today && day <= (cal?.horizonEnd ?? day) && (
                  <NewNeedForm day={day} onCreated={async (id) => { await afterChange(); setSelNeed(id); }} />
                )}
                {selNeed === "new" && cal && day > cal.horizonEnd && (
                  <p className="muted" style={{ marginTop: 10 }}>Legfeljebb {HORIZON_MONTHS} hónapra előre rögzíthető igény.</p>
                )}
                {sel && <NeedDetail key={sel.id} need={sel} today={today} onChanged={afterChange} onDeleted={async () => { setSelNeed(null); await afterChange(); }} />}
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

function addMonths(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function NewNeedForm({ day, onCreated }: { day: string; onCreated: (id: number) => void }) {
  const [slot, setSlot] = useState<SlotType>("afternoon");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const { busy, error, run } = useAction();
  return (
    <form className="form" style={{ marginTop: 12 }} onSubmit={(e) => {
      e.preventDefault();
      let id = 0;
      run(async () => {
        const r = await api<{ id: number }>("/api/pharmacy/needs", {
          body: { day, slotType: slot, startTime: start || null, endTime: end || null },
        });
        id = r.id;
      }, () => onCreated(id));
    }}>
      <h3>Új igény rögzítése</h3>
      <SlotFields slot={slot} setSlot={setSlot} start={start} setStart={setStart} end={end} setEnd={setEnd} idPrefix="need-" />
      {error && <div className="note warn" role="alert">{error}</div>}
      <div className="row"><button className="btn" type="submit" disabled={busy}>Igény rögzítése és helyettesek mutatása</button></div>
    </form>
  );
}

function NeedDetail({ need, today, onChanged, onDeleted }: { need: Need; today: string; onChanged: () => Promise<void>; onDeleted: () => Promise<void> }) {
  const { busy, error, run } = useAction();
  const candUrl = need.status === "open" && need.day >= today ? `/api/pharmacy/needs/${need.id}/candidates` : null;
  const { data: cands } = useApi<Candidate[]>(candUrl);
  const [onlyFull, setOnlyFull] = useState(false);
  const [maxRate, setMaxRate] = useState("");
  const [employ, setEmploy] = useState("");
  const active = need.status === "open" && need.day >= today;


  const header = (
    <div className="row between" style={{ margin: "6px 0 10px" }}>
      <div><b>{slotText(need)}</b> <Tag kind={NEED_STATUS[need.status].tag}>{NEED_STATUS[need.status].label}</Tag></div>
      {active && (
        <button className="btn ghost sm" disabled={busy}
          onClick={() => run(() => api(`/api/pharmacy/needs/${need.id}`, { method: "DELETE" }), onDeleted)}>
          Igény törlése
        </button>
      )}
    </div>
  );

  if (need.status === "booked") {
    return (
      <>
        {header}
        <div className="note" style={{ background: "#ecf8e6", borderColor: "#cdebbd" }}>
          <b>Visszaigazolt foglalás:</b> {need.pharmacistName} · <Icon name="phone" size={14} /> {need.pharmacistPhone}
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <Link className="btn sec sm" href="/foglalasok">Foglalások</Link>
          {need.day >= today && (
            <button className="btn danger sm" disabled={busy}
              onClick={() => confirm("Biztosan lemondja a foglalást?") && run(() => api(`/api/bookings/${need.bookingId}/cancel`, { method: "POST" }), onChanged)}>
              Lemondás
            </button>
          )}
        </div>
        {error && <div className="note warn" role="alert" style={{ marginTop: 10 }}>{error}</div>}
      </>
    );
  }
  if (need.status === "pending") {
    const missed = need.day < today;
    return (
      <>
        {header}
        <div className="note warn">
          <b>{missed ? "Elmaradt kérés:" : "Függő foglalási kérés:"}</b> {need.pharmacistName}
          {need.requestNote && <div className="small" style={{ marginTop: 4 }}>„{need.requestNote}”</div>}
          {!missed && (
            <>
              <div className="small" style={{ marginTop: 4 }}>Amíg ez függőben van, másnak nem küldhet kérést ehhez az igényhez.</div>
              <div className="row" style={{ marginTop: 8 }}>
                <button className="btn danger sm" disabled={busy}
                  onClick={() => run(() => api(`/api/pharmacy/requests/${need.requestId}/withdraw`, { method: "POST" }), onChanged)}>
                  Kérés visszavonása
                </button>
              </div>
            </>
          )}
        </div>
        {error && <div className="note warn" role="alert" style={{ marginTop: 10 }}>{error}</div>}
      </>
    );
  }
  if (need.status === "unfilled") {
    return <>{header}<p className="muted">Ez az igény foglalás nélkül telt el.</p></>;
  }

  let list = cands ?? [];
  if (onlyFull) list = list.filter((c) => c.match === "full");
  if (employ) list = list.filter((c) => c.employmentForm === employ);
  if (maxRate) list = list.filter((c) => c.hourlyRateHuf == null || c.hourlyRateHuf <= Number(maxRate));
  const nFull = list.filter((c) => c.match === "full").length;

  return (
    <>
      {header}
      {error && <div className="note warn" role="alert">{error}</div>}
      <h3 style={{ marginTop: 14 }}>
        Helyettesek ehhez az igényhez{" "}
        <span className="muted small">({nFull} teljes, {list.length - nFull} részleges vagy kapcsolat)</span>
      </h3>
      <div className="fgrid" style={{ marginBottom: 10 }}>
        <div className="field">
          <label className="lab" htmlFor="fmax">Max. óradíj (Ft)</label>
          <input type="number" id="fmax" step={100} min={0} placeholder="pl. 6500" value={maxRate} onChange={(e) => setMaxRate(e.target.value)} />
        </div>
        <div className="field">
          <label className="lab" htmlFor="femp">Foglalkoztatási forma</label>
          <select id="femp" value={employ} onChange={(e) => setEmploy(e.target.value)}>
            <option value="">Mindegy</option>
            {Object.entries(EMPLOYMENT).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <label className="check full"><input type="checkbox" checked={onlyFull} onChange={(e) => setOnlyFull(e.target.checked)} /> Csak teljes egyezés</label>
      </div>
      {cands == null ? <div className="empty">Betöltés…</div>
        : list.length ? list.map((c) => <CandidateCard key={c.pharmacistId} c={c} needId={need.id} onSent={onChanged} />)
        : <div className="empty">Nincs a feltételeknek megfelelő szabad helyettes erre az igényre.</div>}
      {maxRate && <p className="tiny muted" style={{ marginTop: 8 }}>Az óradíj nélküli helyettesek (telefonos egyeztetés) a díjszűrőtől függetlenül megjelennek.</p>}
    </>
  );
}

function CandidateCard({ c, needId, onSent }: { c: Candidate; needId: number; onSent: () => Promise<void> }) {
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState("");
  const { busy, error, run } = useAction();
  const matchTag = c.match === "full" ? <Tag kind="green">Teljes egyezés</Tag>
    : c.match === "partial" ? <Tag kind="warn">Részleges egyezés</Tag>
    : <Tag kind="grey">Kapcsolat – nincs megadott elérhetőség</Tag>;
  const send = () => run(() => api(`/api/pharmacy/needs/${needId}/requests`, { body: { pharmacistId: c.pharmacistId, note: note.trim() || null } }), onSent);
  return (
    <div className={"cand " + (c.match === "full" ? "full" : "partial")}>
      <span className="avatar">{initials(c.displayName)}</span>
      <div>
        <div className="row between"><b>{c.displayName}</b>{matchTag}</div>
        <div className="meta">
          <span><Stars avg={c.avgStars} n={c.reviewCount} /></span>
          <span>{c.points} pont</span>
          {c.yearsOfExperience != null && <span>{c.yearsOfExperience} év tapasztalat</span>}
          {c.isConnected && <span>Kapcsolat</span>}
          {c.isPrivate && <span>Privát profil</span>}
        </div>
        <div className="meta" style={{ marginTop: 3 }}>
          {c.availabilitySummary && <span>Szabad: <b>{c.availabilitySummary}</b></span>}
          <span>{huf(c.hourlyRateHuf)}</span>
          {c.employmentForm && <span>{EMPLOYMENT[c.employmentForm]}</span>}
          <span><Icon name="phone" size={13} /> {c.phone}</span>
        </div>
      </div>
      <div className="acts">
        {noteOpen ? (
          <div style={{ flex: 1 }}>
            <textarea rows={2} maxLength={500} placeholder="Megjegyzés a helyettesnek (opcionális)" value={note}
              onChange={(e) => setNote(e.target.value)} style={{ width: "100%" }} />
            <div className="row" style={{ marginTop: 6 }}>
              <button className="btn sm" disabled={busy} onClick={send}>Kérés elküldése</button>
              <button className="btn ghost sm" onClick={() => setNoteOpen(false)}>Mégse</button>
              <span className="tiny muted">{note.length}/500</span>
            </div>
          </div>
        ) : (
          <>
            <button className="btn sm" onClick={() => setNoteOpen(true)}>Foglalási kérés küldése</button>
            <Link className="btn ghost sm" href={`/helyettesek/${c.pharmacistId}`}>Profil és naptár</Link>
          </>
        )}
      </div>
      {error && <div className="note warn" role="alert" style={{ gridColumn: "1/-1" }}>{error}</div>}
    </div>
  );
}
