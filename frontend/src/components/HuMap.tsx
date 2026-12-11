import MAP from "@/data/map.json";

type MapData = Record<string, { d: string; c: [number, number] }> & { _bp: [number, number]; _h: number };
const M = MAP as unknown as MapData;
const COUNTIES = Object.keys(M).filter((k) => !k.startsWith("_"));

/**
 * Magyarország megyetérképe. `state` megyenév → "on" (teljes) | "part" (részleges) | undefined.
 * `labels` megadásakor a címkék mögé szám kerül (hőtérkép). `onPick` nélkül nem kattintható.
 */
export function HuMap({ state, counts, onPick }: {
  state: Record<string, "on" | "part" | undefined>;
  counts?: Record<string, number>;
  onPick?: (county: string) => void;
}) {
  const heat = counts != null;
  const short = (c: string, n: number) => (c.length > n ? c.split("-")[0] + "…" : c);
  const [bx, by] = M._bp;
  const bp = state["Budapest"];
  const act = (c: string) => onPick ? {
    onClick: () => onPick(c),
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(c); } },
    tabIndex: 0, role: "button", "aria-pressed": !!state[c],
  } : {};
  return (
    <svg className={"map" + (heat ? " heat" : "")} viewBox={`0 0 1000 ${M._h}`} role="img" aria-label="Magyarország megyetérképe">
      {COUNTIES.map((c) => (
        <g key={c}>
          <path d={M[c].d} className={state[c] ?? ""} {...act(c)}><title>{c}</title></path>
          <text x={M[c].c[0]} y={M[c].c[1] + 4} className={state[c] === "on" ? "lbl-on" : ""}>
            {heat ? `${short(c, 14)} (${counts![c] ?? 0})` : short(c, 16)}
          </text>
        </g>
      ))}
      <g className={"bp" + (bp ? " on" : "")} {...act("Budapest")}>
        <title>Budapest</title>
        <circle cx={bx} cy={by} r={24} />
        <text x={bx} y={by + 4} textAnchor="middle">{heat ? `BP (${counts!["Budapest"] ?? 0})` : "BP"}</text>
      </g>
    </svg>
  );
}
