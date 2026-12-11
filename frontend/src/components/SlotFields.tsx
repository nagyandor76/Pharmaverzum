"use client";

import { SLOTS } from "@/lib/format";
import type { SlotType } from "@/lib/types";

export function SlotFields({ slot, setSlot, start, setStart, end, setEnd, idPrefix }: {
  slot: SlotType; setSlot: (s: SlotType) => void;
  start: string; setStart: (s: string) => void;
  end: string; setEnd: (s: string) => void;
  idPrefix: string;
}) {
  return (
    <>
      <div className="field">
        <span className="lab">Idősáv</span>
        <div className="seg" role="radiogroup">
          {(Object.keys(SLOTS) as SlotType[]).map((k) => (
            <label key={k}>
              <input type="radio" name={idPrefix + "slot"} value={k} checked={slot === k} onChange={() => setSlot(k)} />
              {SLOTS[k].label}
            </label>
          ))}
        </div>
      </div>
      <div className="fgrid">
        <div className="field">
          <label className="lab" htmlFor={idPrefix + "from"}>Kezdés (opcionális)</label>
          <input type="time" id={idPrefix + "from"} value={start} onChange={(e) => setStart(e.target.value)} />
        </div>
        <div className="field">
          <label className="lab" htmlFor={idPrefix + "to"}>Befejezés (opcionális)</label>
          <input type="time" id={idPrefix + "to"} value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
      </div>
      <p className="tiny muted">
        Alapértelmezés: délelőtt 8–13, délután 13–20, egész nap 8–20, ügyelet 20–8 (másnap reggelig).
      </p>
    </>
  );
}
