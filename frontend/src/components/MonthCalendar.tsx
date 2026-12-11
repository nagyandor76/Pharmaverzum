"use client";

import { useApi } from "@/lib/useApi";
import { DOW_SHORT, MONTHS, isoDay } from "@/lib/format";
import type { Holiday } from "@/lib/types";

/** "2026-12" → első és utolsó nap. */
export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  return { from: isoDay(new Date(y, m - 1, 1)), to: isoDay(new Date(y, m, 0)) };
}
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function useHolidays(from: string, to: string): Map<string, string> {
  const { data } = useApi<Holiday[]>(`/api/ref/holidays?from=${from}&to=${to}`);
  return new Map((data ?? []).map((d) => [d.day, d.name]));
}

export function MonthNav({ month, min, max, onChange }: { month: string; min: string; max: string; onChange: (m: string) => void }) {
  const [y, m] = month.split("-").map(Number);
  return (
    <div className="calhead">
      <button className="btn sec sm" disabled={month <= min} onClick={() => onChange(shiftMonth(month, -1))} aria-label="Előző hónap">‹</button>
      <h2>{y}. {MONTHS[m - 1]}</h2>
      <button className="btn sec sm" disabled={month >= max} onClick={() => onChange(shiftMonth(month, 1))} aria-label="Következő hónap">›</button>
    </div>
  );
}

export function MonthCalendar({ month, today, selected, holidays, onPick, cell }: {
  month: string;
  today: string;
  selected: string | null;
  holidays: Map<string, string>;
  onPick: (day: string) => void;
  cell: (day: string) => React.ReactNode;
}) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(y, m, 0).getDate();
  return (
    <div className="cal" role="grid">
      {DOW_SHORT.map((d) => <div className="dow" key={d}>{d}</div>)}
      {Array.from({ length: lead }, (_, i) => <div className="day out" aria-hidden="true" key={"o" + i} />)}
      {Array.from({ length: days }, (_, i) => {
        const date = new Date(y, m - 1, i + 1);
        const ds = isoDay(date);
        const dow = date.getDay();
        const cls = ["day", ds < today && "past", (dow === 0 || dow === 6) && "wk", holidays.has(ds) && "hol", ds === today && "today", ds === selected && "sel"]
          .filter(Boolean).join(" ");
        return (
          <button className={cls} key={ds} onClick={() => onPick(ds)} title={holidays.get(ds)} aria-pressed={ds === selected}>
            <span className="dn">{i + 1}</span>
            {cell(ds)}
          </button>
        );
      })}
    </div>
  );
}
