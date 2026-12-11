export function PageHead({ title, children, actions }: { title: string; children?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {children ? <p className="muted">{children}</p> : null}
      </div>
      {actions}
    </div>
  );
}

export function Kpi({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div className="card kpi">
      <div className="v">{value}</div>
      <div className="l">{label}</div>
    </div>
  );
}

export function Tag({ kind, children }: { kind?: string; children: React.ReactNode }) {
  return <span className={"tag" + (kind ? " " + kind : "")}>{children}</span>;
}

export function DotsSvg() {
  const dots = [[50, 50, 9], [50, 30, 6], [50, 70, 6], [30, 50, 6], [70, 50, 6], [33, 33, 4], [67, 33, 4], [33, 67, 4], [67, 67, 4], [50, 14, 3], [50, 86, 3], [14, 50, 3], [86, 50, 3]];
  return (
    <svg className="dots" width="320" height="320" viewBox="0 0 100 100" aria-hidden="true">
      {dots.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#fff" />)}
    </svg>
  );
}

export function SoonPage({ title, text }: { title: string; text: string }) {
  return (
    <>
      <PageHead title={title}>{text}</PageHead>
      <div className="card">
        <div className="empty">Ez a funkció a következő fejlesztési szakaszban érkezik.</div>
      </div>
    </>
  );
}
