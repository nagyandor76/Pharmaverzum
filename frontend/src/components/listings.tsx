import Link from "next/link";
import { Icon } from "@/components/Icon";
import { ft } from "@/lib/format";
import type { County, SaleListingCard } from "@/lib/types";

/** Rövidített leírás a kártyákhoz. */
export function excerpt(text: string, max = 180): string {
  return text.length <= max ? text : text.slice(0, max).replace(/\s+\S*$/, "") + "…";
}

/** Kapcsolattartó: a név mindig látszik, a telefon és az e-mail csak belépve (a vendég meg sem kapja az API-tól). */
export function Contact({ name, phone, email, loggedIn }: { name: string | null; phone: string | null; email: string | null; loggedIn: boolean }) {
  return (
    <>
      <dl className="kv">
        {name && <><dt>Kapcsolattartó</dt><dd>{name}</dd></>}
        {phone && <><dt>Telefon</dt><dd><a href={`tel:${phone.replace(/\s/g, "")}`}>{phone}</a></dd></>}
        {email && <><dt>E-mail</dt><dd><a href={`mailto:${email}`}>{email}</a></dd></>}
      </dl>
      {!loggedIn && <p className="tiny muted" style={{ margin: "6px 0 0" }}>A telefonszám és az e-mail cím belépés után látható.</p>}
    </>
  );
}

/** Kép helyőrző (a képfeltöltés később jön). */
export function ImagePlaceholder({ count, icon }: { count: number; icon: string }) {
  return (
    <div className="img-ph" aria-hidden="true">
      <Icon name={count ? "img" : icon} size={28} />
      {count > 0 && <span className="small" style={{ marginLeft: 6 }}>{count} kép</span>}
    </div>
  );
}

export function CountySelect({ counties, value, name = "megye" }: { counties: County[] | null; value: string; name?: string }) {
  return (
    <div className="field">
      <label className="lab" htmlFor={name}>Megye</label>
      <select id={name} name={name} defaultValue={value}>
        <option value="">Összes</option>
        {(counties ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </div>
  );
}

/** Szűrőűrlap: GET-tel az URL-be írja a feltételeket, így a szűrt lista megosztható és JavaScript nélkül is működik. */
export function FilterForm({ action, hidden, children }: { action: string; hidden?: Record<string, string>; children: React.ReactNode }) {
  return (
    <form className="card" method="get" action={action} style={{ marginBottom: 14 }}>
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <div className="grid g3">{children}</div>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn sec sm" type="submit">Szűrés</button>
        <Link className="btn ghost sm" href={action + (hidden && Object.keys(hidden).length ? "?" + new URLSearchParams(hidden) : "")}>Szűrők törlése</Link>
      </div>
    </form>
  );
}

/** Szám a lekérdezési paraméterből, vagy üres. */
export function numParam(v: string | string[] | undefined): string {
  return typeof v === "string" && /^\d+$/.test(v) ? v : "";
}
export function oneOf(v: string | string[] | undefined, allowed: Record<string, string>): string {
  return typeof v === "string" && v in allowed ? v : "";
}
export function query(params: Record<string, string | number | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") q.set(k, String(v));
  const s = q.toString();
  return s ? "?" + s : "";
}

/** Ingatlan: "Ingatlannal együtt, lakással" vagy "Bérelt (650 000 Ft/hó)". */
export function tenureText(s: SaleListingCard): string {
  if (s.propertyTenure === "owned") return "Ingatlannal együtt" + (s.includesApartment ? ", lakással" : "");
  if (s.propertyTenure === "rented") return "Bérelt" + (s.monthlyRentHuf ? ` (${ft(s.monthlyRentHuf)}/hó)` : "");
  return "Nincs megadva";
}
