export function Stars({ avg, n }: { avg: number | null | undefined; n?: number }) {
  if (avg == null) return <span className="muted small">még nincs értékelés</span>;
  const full = Math.round(avg);
  return (
    <span className="stars" title={`${avg.toFixed(1)} / 5`}>
      {"★".repeat(full)}<span className="off">{"★".repeat(5 - full)}</span>
      <span className="muted small"> {avg.toFixed(1)}{n != null ? ` (${n})` : ""}</span>
    </span>
  );
}
