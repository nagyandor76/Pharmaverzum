import type { ItemState, NeedStatus, SlotType } from "./types";

export const MONTHS = ["január", "február", "március", "április", "május", "június", "július", "augusztus", "szeptember", "október", "november", "december"];
export const DOW = ["vasárnap", "hétfő", "kedd", "szerda", "csütörtök", "péntek", "szombat"];
export const DOW_SHORT = ["H", "K", "Sze", "Cs", "P", "Szo", "V"];

export const SLOTS: Record<SlotType, { label: string; short: string; start: string; end: string }> = {
  morning: { label: "Délelőtt", short: "DE", start: "08:00", end: "13:00" },
  afternoon: { label: "Délután", short: "DU", start: "13:00", end: "20:00" },
  full_day: { label: "Egész nap", short: "Egész", start: "08:00", end: "20:00" },
  night_duty: { label: "Ügyelet", short: "Ügy.", start: "20:00", end: "08:00" },
};

export const EMPLOYMENT: Record<string, string> = {
  invoicing: "Számlás (vállalkozó)",
  simplified: "Egyszerűsített foglalkoztatás",
};
export const PHARMACY_TYPES: Record<string, string> = {
  public: "Közforgalmú gyógyszertár",
  branch: "Fiókgyógyszertár",
  dispensary: "Kézigyógyszertár",
};

export const JOB_TITLES: Record<string, string> = {
  pharmacist: "Gyógyszerész",
  head_pharmacist: "Gyógyszertár-vezető gyógyszerész",
  deputy_head_pharmacist: "Vezető-helyettes gyógyszerész",
};
export const AD_CATEGORIES: Record<string, string> = {
  furniture: "Bútor és berendezés",
  equipment: "Eszköz és gép",
  service: "Szolgáltatás",
  other: "Egyéb",
};
export const OFFER_KINDS: Record<string, string> = { offer: "Kínál", wanted: "Keres" };
export const TENURES: Record<string, string> = { owned: "Ingatlannal együtt", rented: "Bérelt helyiség" };
export const QUALIFICATIONS: Record<string, string> = { pharmacist: "Gyógyszerész", assistant: "Szakasszisztens" };
export const VISIBILITY: Record<string, string> = { public: "Mindenki", members: "Csak belépett felhasználók", hidden: "Senki" };

/** Forintösszeg: "1 200 000 Ft". */
export function ft(n: number): string {
  return `${n.toLocaleString("hu-HU")} Ft`;
}
/** Millió forint egy tizedesre: "24 M Ft", "9,5 M Ft". */
export function mft(n: number): string {
  return `${(Math.round(n / 100000) / 10).toLocaleString("hu-HU")} M Ft`;
}

/** "2026-12-15" → Date helyi időben (nem UTC). */
export function parseDay(d: string): Date {
  const [y, m, day] = d.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, day);
}
export function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function addDays(d: string, n: number): string {
  const x = parseDay(d);
  x.setDate(x.getDate() + n);
  return isoDay(x);
}
export function fmtDate(d: string, withDow = true): string {
  const x = parseDay(d);
  return `${x.getFullYear()}. ${MONTHS[x.getMonth()]} ${x.getDate()}.` + (withDow ? ` (${DOW[x.getDay()]})` : "");
}
export function fmtShortDate(d: string): string {
  const x = parseDay(d);
  return `${MONTHS[x.getMonth()].slice(0, 3)}. ${x.getDate()}.`;
}
export const hm = (t: string) => t.slice(0, 5);

export function slotText(s: { slotType: SlotType; startTime: string; endTime: string }): string {
  const def = SLOTS[s.slotType];
  const custom = hm(s.startTime) !== def.start || hm(s.endTime) !== def.end;
  return custom ? `${def.label} ${hm(s.startTime)}–${hm(s.endTime)}` : `${def.label} (${def.start}–${def.end})`;
}

export function initials(name: string): string {
  return name.replace(/^Dr\.\s*/, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}

export function ago(ts: string): string {
  const diff = (Date.now() - new Date(ts).getTime()) / 60000;
  if (diff < 1) return "most";
  if (diff < 60) return `${Math.round(diff)} perce`;
  if (diff < 60 * 24) return `${Math.round(diff / 60)} órája`;
  const days = Math.round(diff / 1440);
  return days === 1 ? "tegnap" : `${days} napja`;
}

export function huf(n: number | null | undefined): string {
  return n == null ? "telefonos egyeztetés" : `${n.toLocaleString("hu-HU")} Ft/óra`;
}

export const NEED_STATUS: Record<NeedStatus, { label: string; tag: string }> = {
  open: { label: "Nyitott", tag: "" },
  pending: { label: "Függő kérés", tag: "warn" },
  booked: { label: "Foglalt", tag: "green" },
  unfilled: { label: "Betöltetlen", tag: "grey" },
};

export const ITEM_STATE: Record<ItemState, { label: string; tag: string }> = {
  request_pending: { label: "Függő", tag: "warn" },
  request_missed: { label: "Elmaradt", tag: "grey" },
  request_declined: { label: "Elutasítva", tag: "red" },
  request_withdrawn: { label: "Visszavonva", tag: "grey" },
  request_superseded: { label: "Ütközés miatt elutasítva", tag: "red" },
  booking_upcoming: { label: "Visszaigazolva", tag: "green" },
  booking_completed: { label: "Teljesítve", tag: "green" },
  booking_cancelled: { label: "Lemondva", tag: "red" },
};

/** Budapesti mai nap ISO-formában (a futtató gép időzónájától függetlenül). */
export function budapestToday(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Budapest" }).format(new Date());
}

/** Rövid felirat a naptárcellába: alapértelmezett óráknál a sáv rövid neve, egyébként az órák. */
export function slotChip(s: { slotType: SlotType; startTime: string; endTime: string }): string {
  const def = SLOTS[s.slotType];
  return hm(s.startTime) === def.start && hm(s.endTime) === def.end ? def.short : `${hm(s.startTime)}–${hm(s.endTime)}`;
}
