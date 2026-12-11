"use client";

import Link from "next/link";
import { useState } from "react";
import { MonthCalendar, MonthNav, monthRange, useHolidays } from "@/components/MonthCalendar";
import { SlotFields } from "@/components/SlotFields";
import { PageHead, Tag } from "@/components/ui";
import { api } from "@/lib/client-api";
import { addDays, DOW_SHORT, fmtDate, SLOTS, slotChip, slotText } from "@/lib/format";
import type { PharmacistCalendar, SlotType } from "@/lib/types";
import { useAction } from "@/lib/useAction";
import { useApi } from "@/lib/useApi";

export function AvailabilityPlanner({ today }: { today: string }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState<string | null>(null);
  const { from, to } = monthRange(month);
  const { data: cal, reload } = useApi<PharmacistCalendar>(`/api/pharmacist/calendar?from=${from}&to=${to}`);
  const holidays = useHolidays(from, to);
  const horizonEnd = cal?.horizonEnd ?? addDays(today, 92);

  const avOn = (d: string) => (cal?.availability ?? []).filter((a) => a.day === d);
  const bkOn = (d: string) => (cal?.bookings ?? []).filter((b) => b.day === d);
  const rqOn = (d: string) => (cal?.pendingRequests ?? []).filter((r) => r.day === d);

  const cell = (d: string) => (
    <>
      {bkOn(d).map((b) => <span key={"b" + b.bookingId} className="chip c-book" title={b.pharmacyName}>{SLOTS[b.slotType].short} · {b.pharmacyName.split(" ")[0]}</span>)}
      {avOn(d).map((a) => <span key={"a" + a.id} className="chip c-av" title={slotText(a)}>{slotChip(a)}</span>)}
      {rqOn(d).map((r) => <span key={"r" + r.requestId} className="chip c-pend">kérés</span>)}
    </>
  );

  return (
    <>
      <PageHead title="Naptáram">
        A területén lévő patikák ezt látják. Egy napra több, egymással nem átfedő sávot is megadhat, legfeljebb 3
        hónapra előre. A patikák részleges egyezésnél is megtalálják.
      </PageHead>
      <div className="split">
        <div className="card">
          <MonthNav month={month} min={today.slice(0, 7)} max={horizonEnd.slice(0, 7)} onChange={setMonth} />
          <MonthCalendar month={month} today={today} selected={day} holidays={holidays} onPick={setDay} cell={cell} />
          <div className="legend">
            <span><i style={{ background: "#e5f4ff", border: "1px solid #b9e0f5" }} />szabad (megadott elérhetőség)</span>
            <span><i style={{ background: "var(--warn-bg)", border: "1px solid #f6d9a8" }} />függő kérés</span>
            <span><i style={{ background: "#ecf8e6", border: "1px solid #cdebbd" }} />visszaigazolt foglalás</span>
          </div>
        </div>
        <div className="sticky">
          {day ? (
            <DayPanel key={day} day={day} today={today} horizonEnd={horizonEnd} holiday={holidays.get(day)}
              cal={cal} onClose={() => setDay(null)} onChanged={reload} />
          ) : (
            <div className="card">
              <h2>Szabad idő megadása</h2>
              <p className="muted">
                Kattintson egy napra, és adja meg, mikor vállal helyettesítést: délelőtt, délután, egész nap vagy
                ügyelet – pontos órákkal is. Több napot a gyors kitöltéssel adhat meg.
              </p>
            </div>
          )}
          <BulkFill today={today} horizonEnd={horizonEnd} onDone={async (m) => { if (m) setMonth(m); await reload(); }} />
        </div>
      </div>
    </>
  );
}

function DayPanel({ day, today, horizonEnd, holiday, cal, onClose, onChanged }: {
  day: string; today: string; horizonEnd: string; holiday?: string;
  cal: PharmacistCalendar | null; onClose: () => void; onChanged: () => Promise<void>;
}) {
  const [slot, setSlot] = useState<SlotType>("full_day");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const { busy, error, run } = useAction();
  const avs = (cal?.availability ?? []).filter((a) => a.day === day);
  const bks = (cal?.bookings ?? []).filter((b) => b.day === day);
  const rqs = (cal?.pendingRequests ?? []).filter((r) => r.day === day);
  const editable = day >= today && day <= horizonEnd;

  return (
    <div className="card">
      <div className="row between">
        <h2 style={{ margin: 0 }}>{fmtDate(day)}</h2>
        <button className="btn ghost sm" onClick={onClose} aria-label="Bezárás">✕</button>
      </div>
      {holiday && <Tag kind="red">{holiday}</Tag>}
      {bks.map((b) => (
        <div key={b.bookingId} className="note" style={{ background: "#ecf8e6", borderColor: "#cdebbd", marginTop: 10 }}>
          Visszaigazolt foglalás: <b>{b.pharmacyName}</b> · {slotText(b)}
        </div>
      ))}
      {rqs.map((r) => (
        <div key={r.requestId} className="note warn" style={{ marginTop: 10 }}>
          Függő kérés: <b>{r.pharmacyName}</b> · {slotText(r)} – <Link href="/foglalasok">válaszolok</Link>
        </div>
      ))}
      <h3 style={{ marginTop: 14 }}>Megadott szabad idő</h3>
      {avs.length ? (
        <div className="list">
          {avs.map((a) => (
            <div className="li" key={a.id}>
              <div className="grow">{slotText(a)}</div>
              {editable && (
                <button className="btn ghost sm" disabled={busy}
                  onClick={() => run(() => api(`/api/pharmacist/calendar/availability/${a.id}`, { method: "DELETE" }), onChanged)}>
                  Törlés
                </button>
              )}
            </div>
          ))}
        </div>
      ) : <p className="muted small">Erre a napra nincs megadott szabad ideje.</p>}
      {editable ? (
        <form className="form" style={{ marginTop: 12 }} onSubmit={(e) => {
          e.preventDefault();
          run(() => api("/api/pharmacist/calendar/availability", { body: { day, slotType: slot, startTime: start || null, endTime: end || null } }), onChanged);
        }}>
          <h3>Új sáv hozzáadása</h3>
          <SlotFields slot={slot} setSlot={setSlot} start={start} setStart={setStart} end={end} setEnd={setEnd} idPrefix="av-" />
          {error && <div className="note warn" role="alert">{error}</div>}
          <div className="row"><button className="btn" type="submit" disabled={busy}>Hozzáadás</button></div>
        </form>
      ) : (
        <p className="muted small" style={{ marginTop: 10 }}>{day < today ? "Múltbeli nap – nem módosítható." : "Legfeljebb 3 hónapra előre adhat meg szabad időt."}</p>
      )}
    </div>
  );
}

function BulkFill({ today, horizonEnd, onDone }: { today: string; horizonEnd: string; onDone: (month?: string) => Promise<void> }) {
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [slot, setSlot] = useState<SlotType>("full_day");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(addDays(today, 27) > horizonEnd ? horizonEnd : addDays(today, 27));
  const [result, setResult] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  const toggle = (d: number) => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d]);

  return (
    <div className="card" style={{ marginTop: 14 }}>
      <h3>Gyors kitöltés</h3>
      <form className="form" onSubmit={(e) => {
        e.preventDefault();
        setResult(null);
        run(async () => {
          const r = await api<{ created: number; skipped: number }>("/api/pharmacist/calendar/availability/bulk", {
            body: { from, to, weekdays: days, slotType: slot, startTime: start || null, endTime: end || null },
          });
          setResult(`${r.created} nap felvéve` + (r.skipped ? `, ${r.skipped} nap kihagyva ütközés miatt.` : "."));
        }, () => onDone(from.slice(0, 7)));
      }}>
        <div className="field">
          <span className="lab">Napok</span>
          <div className="chips">
            {DOW_SHORT.map((d, i) => (
              <button type="button" key={d} className={"chipbtn" + (days.includes(i + 1) ? " on" : "")}
                aria-pressed={days.includes(i + 1)} onClick={() => toggle(i + 1)}>{d}</button>
            ))}
          </div>
        </div>
        <SlotFields slot={slot} setSlot={setSlot} start={start} setStart={setStart} end={end} setEnd={setEnd} idPrefix="bulk-" />
        <div className="fgrid">
          <div className="field">
            <label className="lab" htmlFor="bf">Időszak kezdete</label>
            <input type="date" id="bf" value={from} min={today} max={horizonEnd} onChange={(e) => setFrom(e.target.value)} required />
          </div>
          <div className="field">
            <label className="lab" htmlFor="bto">Vége</label>
            <input type="date" id="bto" value={to} min={from} max={horizonEnd} onChange={(e) => setTo(e.target.value)} required />
          </div>
        </div>
        {error && <div className="note warn" role="alert">{error}</div>}
        {result && <div className="note" role="status">{result}</div>}
        <div className="row"><button className="btn sec" type="submit" disabled={busy || !days.length}>Kitöltés</button></div>
      </form>
    </div>
  );
}

