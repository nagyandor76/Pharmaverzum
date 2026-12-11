"use client";

import { useState } from "react";
import { HuMap } from "@/components/HuMap";
import { PageHead } from "@/components/ui";
import { api } from "@/lib/client-api";
import type { AreaItem, County, Locality } from "@/lib/types";
import { useAction } from "@/lib/useAction";
import { useApi } from "@/lib/useApi";

/** megye id → null (egész megye) | kijelölt települések */
type Area = Map<number, Map<number, string> | null>;

function toArea(items: AreaItem[]): Area {
  const a: Area = new Map();
  for (const it of items) {
    if (it.localityId == null) a.set(it.countyId, null);
    else if (a.get(it.countyId) !== null) {
      const m = a.get(it.countyId) ?? new Map<number, string>();
      m.set(it.localityId, it.localityName ?? "");
      a.set(it.countyId, m);
    }
  }
  return a;
}

export function AreaEditor({ counties, initial }: { counties: County[]; initial: AreaItem[] }) {
  const [area, setArea] = useState<Area>(() => toArea(initial));
  const [open, setOpen] = useState<number | null>(null);
  const { busy, error, run } = useAction();
  const byName = new Map(counties.map((c) => [c.name, c]));
  const byId = new Map(counties.map((c) => [c.id, c]));

  async function save(next: Area) {
    setArea(next);
    const items: { countyId: number; localityId: number | null }[] = [];
    next.forEach((locs, countyId) => {
      if (locs === null) items.push({ countyId, localityId: null });
      else locs.forEach((_, localityId) => items.push({ countyId, localityId }));
    });
    await run(() => api("/api/pharmacist/area", { method: "PUT", body: items }));
  }

  function toggleCounty(name: string) {
    const c = byName.get(name);
    if (!c) return;
    const next = new Map(area);
    if (next.has(c.id)) { next.delete(c.id); if (open === c.id) setOpen(null); }
    else { next.set(c.id, null); setOpen(c.id); }
    save(next);
  }

  const state: Record<string, "on" | "part"> = {};
  area.forEach((locs, id) => {
    const c = byId.get(id);
    if (c) state[c.name] = locs === null ? "on" : "part";
  });

  const selected = counties.filter((c) => area.has(c.id));
  return (
    <>
      <PageHead title="Területem">
        Az itt kijelölt helyeken működő gyógyszertárak látják a szabad idejét a naptárukban. Kattintson a térképen a
        megyékre (vagy a Budapest körre), majd szűkítsen településekre vagy kerületekre, ha szeretne.
      </PageHead>
      <div className="split">
        <div className="card">
          <HuMap state={state} onPick={toggleCounty} />
          <div className="legend">
            <span><i style={{ background: "var(--sky)" }} />teljes megye</span>
            <span><i style={{ background: "#8fd3f2" }} />csak kijelölt települések</span>
          </div>
        </div>
        <div className="card">
          <h2>Kijelölt terület</h2>
          {error && <div className="note warn" role="alert">{error}</div>}
          {busy && <p className="tiny muted">Mentés…</p>}
          {!selected.length && <div className="note">Még nincs kijelölt terület. Kattintson a térképen egy megyére.</div>}
          {selected.map((c) => (
            <CountyRefine key={c.id} county={c} locs={area.get(c.id) ?? null} open={open === c.id}
              onOpen={() => setOpen(open === c.id ? null : c.id)}
              onRemove={() => toggleCounty(c.name)}
              onChange={(locs) => { const next = new Map(area); next.set(c.id, locs); save(next); }} />
          ))}
        </div>
      </div>
    </>
  );
}

function CountyRefine({ county, locs, open, onOpen, onRemove, onChange }: {
  county: County;
  locs: Map<number, string> | null;
  open: boolean;
  onOpen: () => void;
  onRemove: () => void;
  onChange: (locs: Map<number, string> | null) => void;
}) {
  const [q, setQ] = useState("");
  const { data: all } = useApi<Locality[]>(open ? `/api/ref/counties/${county.id}/localities` : null);
  const summary = locs === null ? (county.isCapital ? "egész Budapest" : "egész megye") : [...locs.values()].join(", ");
  const bp = county.isCapital;

  function toggle(l: Locality) {
    const m = new Map(locs ?? []);
    if (m.has(l.id)) m.delete(l.id); else m.set(l.id, l.name);
    onChange(m.size ? m : null);
  }

  const matches = (all ?? []).filter((l) => bp || (q.length >= 2 && l.name.toLowerCase().includes(q.toLowerCase()))).slice(0, bp ? 30 : 12);
  return (
    <div className="fsec" style={{ marginTop: 10 }}>
      <div className="row between">
        <h4 style={{ margin: 0 }}>{bp ? "Budapest" : county.name + " megye"}</h4>
        <span className="row">
          <button className="btn ghost sm" onClick={onOpen} aria-expanded={open}>{open ? "Kész" : "Szűkítés"}</button>
          <button className="btn ghost sm" onClick={onRemove}>Eltávolítás</button>
        </span>
      </div>
      <p className="small" style={{ margin: "4px 0 0" }}>{summary}</p>
      {open && (
        <div style={{ marginTop: 8 }}>
          <div className="chips">
            <button className={"chipbtn" + (locs === null ? " on" : "")} onClick={() => onChange(null)}>
              {bp ? "Egész Budapest" : "Egész megye"}
            </button>
            {!bp && locs && [...locs].map(([id, name]) => (
              <button key={id} className="chipbtn on" onClick={() => toggle({ id, name } as Locality)} title="Eltávolítás">{name} ✕</button>
            ))}
            {bp && matches.map((l) => (
              <button key={l.id} className={"chipbtn" + (locs?.has(l.id) ? " on" : "")} onClick={() => toggle(l)}>{l.name}</button>
            ))}
          </div>
          {!bp && (
            <div className="field" style={{ marginTop: 8 }}>
              <label className="lab" htmlFor={"q" + county.id}>Település hozzáadása</label>
              <input id={"q" + county.id} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Kezdje el gépelni (min. 2 betű)" />
              {q.length >= 2 && (
                <div className="chips" style={{ marginTop: 6 }}>
                  {matches.filter((l) => !locs?.has(l.id)).map((l) => (
                    <button key={l.id} className="chipbtn" onClick={() => { toggle(l); setQ(""); }}>+ {l.name}</button>
                  ))}
                  {!matches.length && <span className="tiny muted">Nincs találat.</span>}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
