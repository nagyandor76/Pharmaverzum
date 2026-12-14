"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PageHead } from "@/components/ui";
import { api } from "@/lib/client-api";
import { EMPLOYMENT, PHARMACY_TYPES, QUALIFICATIONS, VISIBILITY } from "@/lib/format";
import type { PharmacistProfile, PharmacyProfile, Qualification, Visibility } from "@/lib/types";
import { useAction } from "@/lib/useAction";

function Saved({ ok }: { ok: boolean }) {
  return ok ? <div className="note" role="status">Mentve.</div> : null;
}

function Text({ id, label, value, onChange, type = "text", required, hint }: {
  id: string; label: string; value: string; onChange: (v: string) => void; type?: string; required?: boolean; hint?: string;
}) {
  return (
    <div className="field">
      <label className="lab" htmlFor={id}>{label}{required ? " *" : ""}</label>
      <input id={id} type={type} value={value} required={required} onChange={(e) => onChange(e.target.value)} />
      {hint && <span className="tiny muted">{hint}</span>}
    </div>
  );
}

/** Álláskereső mezőjének láthatósága; a telefonszám és az e-mail nem lehet nyilvános. */
function VisibilitySelect({ id, label, value, onChange, noPublic }: {
  id: string; label: string; value: Visibility; onChange: (v: Visibility) => void; noPublic?: boolean;
}) {
  return (
    <div className="field">
      <label className="lab" htmlFor={id}>{label} – ki láthatja?</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as Visibility)}>
        {Object.entries(VISIBILITY).filter(([k]) => !(noPublic && k === "public")).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
    </div>
  );
}

export function PharmacistProfileForm({ initial }: { initial: PharmacistProfile }) {
  const router = useRouter();
  const [p, setP] = useState(initial);
  const [ok, setOk] = useState(false);
  const { busy, error, run } = useAction();
  const set = <K extends keyof PharmacistProfile>(k: K, v: PharmacistProfile[K]) => { setOk(false); setP({ ...p, [k]: v }); };

  return (
    <>
      <PageHead title="Profilom">Felhasználónév: <b>{p.username}</b></PageHead>
      <form className="card form" onSubmit={(e) => {
        e.preventDefault();
        run(() => api("/api/pharmacist/profile", {
          method: "PUT",
          body: {
            displayName: p.displayName, phone: p.phone, email: p.email, notificationEmail: p.notificationEmail || null,
            bio: p.bio || null, yearsOfExperience: p.yearsOfExperience, isLocum: p.isLocum, isOpenToJob: p.isOpenToJob,
            isPrivate: p.isPrivate, hourlyRateHuf: p.hourlyRateHuf, employmentForm: p.employmentForm || null,
            qualification: p.qualification, jobShowExperience: p.jobShowExperience, jobShowBio: p.jobShowBio,
            jobShowArea: p.jobShowArea, jobShowPhone: p.jobShowPhone, jobShowEmail: p.jobShowEmail,
          },
        }), () => { setOk(true); router.refresh(); });
      }}>
        <h2>Alapadatok</h2>
        <div className="fgrid">
          <Text id="dn" label="Név" value={p.displayName} onChange={(v) => set("displayName", v)} required />
          <Text id="ph" label="Telefon" value={p.phone} onChange={(v) => set("phone", v)} required />
          <Text id="em" label="E-mail" type="email" value={p.email} onChange={(v) => set("email", v)} required />
          <div className="field">
            <label className="lab" htmlFor="qual">Végzettség *</label>
            <select id="qual" value={p.qualification} onChange={(e) => set("qualification", e.target.value as Qualification)}>
              {Object.entries(QUALIFICATIONS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <Text id="nem" label="Értesítési e-mail" type="email" value={p.notificationEmail ?? ""} onChange={(v) => set("notificationEmail", v)}
            hint="Ha üres, az e-mail címére küldjük az értesítéseket." />
        </div>
        <h2 style={{ marginTop: 18 }}>Helyettesítés</h2>
        <div className="fgrid">
          <label className="switch"><input type="checkbox" checked={p.isLocum} onChange={(e) => set("isLocum", e.target.checked)} />
            Helyettesítést vállalok</label>
          <label className="check full">
            <input type="checkbox" checked={p.isPrivate} onChange={(e) => set("isPrivate", e.target.checked)} />
            <span><b>Privát profil</b> – csak azok a gyógyszertárak látnak és kérhetnek fel, akikkel már volt foglalásom (Kapcsolat).</span>
          </label>
          <div className="field">
            <label className="lab" htmlFor="rate">Óradíj (Ft)</label>
            <input id="rate" type="number" min={0} step={100} value={p.hourlyRateHuf ?? ""} placeholder="üresen: telefonos egyeztetés"
              onChange={(e) => set("hourlyRateHuf", e.target.value === "" ? null : Number(e.target.value))} />
          </div>
          <div className="field">
            <label className="lab" htmlFor="emp">Foglalkoztatási forma</label>
            <select id="emp" value={p.employmentForm ?? ""} onChange={(e) => set("employmentForm", e.target.value || null)}>
              <option value="">Nincs megadva</option>
              {Object.entries(EMPLOYMENT).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="lab" htmlFor="yrs">Tapasztalat (év)</label>
            <input id="yrs" type="number" min={0} max={60} value={p.yearsOfExperience ?? ""}
              onChange={(e) => set("yearsOfExperience", e.target.value === "" ? null : Number(e.target.value))} />
          </div>
          <div className="field full">
            <label className="lab" htmlFor="bio">Bemutatkozás</label>
            <textarea id="bio" rows={4} value={p.bio ?? ""} onChange={(e) => set("bio", e.target.value)} />
          </div>
        </div>
        <h2 style={{ marginTop: 18 }}>Főállás</h2>
        <label className="switch"><input type="checkbox" checked={p.isOpenToJob} onChange={(e) => set("isOpenToJob", e.target.checked)} />
          Nyitott vagyok főállásra</label>
        <p className="tiny muted" style={{ margin: "4px 0 0" }}>
          Bekapcsolva megjelenik a nyilvános álláskeresők között (név, tapasztalat, bemutatkozás); elérhetősége csak belépett
          felhasználóknak látszik. A neve mindig látszik, vendégeknek rövidítve. Privát profillal nem jelenik meg.
        </p>
        {p.isOpenToJob && (
          <div className="fgrid" style={{ marginTop: 10 }}>
            <VisibilitySelect id="v-exp" label="Tapasztalat" value={p.jobShowExperience} onChange={(v) => set("jobShowExperience", v)} />
            <VisibilitySelect id="v-bio" label="Bemutatkozás" value={p.jobShowBio} onChange={(v) => set("jobShowBio", v)} />
            <VisibilitySelect id="v-area" label="Helyettesítési terület" value={p.jobShowArea} onChange={(v) => set("jobShowArea", v)} />
            <VisibilitySelect id="v-ph" label="Telefonszám" value={p.jobShowPhone} onChange={(v) => set("jobShowPhone", v)} noPublic />
            <VisibilitySelect id="v-em" label="E-mail cím" value={p.jobShowEmail} onChange={(v) => set("jobShowEmail", v)} noPublic />
          </div>
        )}
        <p className="small" style={{ marginTop: 10 }}>
          A területét a <Link href="/teruletem">Területem</Link>, a szabad idejét a <Link href="/naptar">Naptáram</Link> oldalon adhatja meg.
        </p>
        {error && <div className="note warn" role="alert">{error}</div>}
        <Saved ok={ok} />
        <div className="row" style={{ marginTop: 10 }}><button className="btn" type="submit" disabled={busy}>Mentés</button></div>
      </form>
    </>
  );
}

export function PharmacyProfileForm({ initial }: { initial: PharmacyProfile }) {
  const router = useRouter();
  const [p, setP] = useState(initial);
  const [ok, setOk] = useState(false);
  const { busy, error, run } = useAction();
  const set = <K extends keyof PharmacyProfile>(k: K, v: PharmacyProfile[K]) => { setOk(false); setP({ ...p, [k]: v }); };
  const place = [p.postalCode, p.localityName ?? p.countyName].filter(Boolean).join(" ");

  return (
    <>
      <PageHead title="Profilom">Felhasználónév: <b>{p.username}</b></PageHead>
      <form className="card form" onSubmit={(e) => {
        e.preventDefault();
        run(() => api("/api/pharmacy/profile", {
          method: "PUT",
          body: {
            displayName: p.displayName, phone: p.phone ?? "", email: p.email || null, notificationEmail: p.notificationEmail || null,
            pharmacyType: p.pharmacyType, postalCode: p.postalCode || null, streetAddress: p.streetAddress || null, contactName: p.contactName ?? "",
          },
        }), () => { setOk(true); router.refresh(); });
      }}>
        <h2>Gyógyszertár</h2>
        <div className="fgrid">
          <Text id="dn" label="Név" value={p.displayName} onChange={(v) => set("displayName", v)} required />
          <div className="field">
            <label className="lab" htmlFor="pt">Típus</label>
            <select id="pt" value={p.pharmacyType} onChange={(e) => set("pharmacyType", e.target.value as PharmacyProfile["pharmacyType"])}>
              {Object.entries(PHARMACY_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <div className="field">
            <span className="lab">Település</span>
            <div>{place}</div>
            <span className="tiny muted">A helyszín nem módosítható, mert erre épül a helyettesek területi egyezése.</span>
          </div>
          <Text id="st" label="Utca, házszám" value={p.streetAddress ?? ""} onChange={(v) => set("streetAddress", v)} />
          <Text id="pc" label="Irányítószám" value={p.postalCode ?? ""} onChange={(v) => set("postalCode", v)} />
        </div>
        <h2 style={{ marginTop: 18 }}>Kapcsolattartás</h2>
        <div className="fgrid">
          <Text id="cn" label="Kapcsolattartó neve" value={p.contactName ?? ""} onChange={(v) => set("contactName", v)} required />
          <Text id="ph" label="Telefon" value={p.phone ?? ""} onChange={(v) => set("phone", v)} required />
          <Text id="em" label="E-mail" type="email" value={p.email ?? ""} onChange={(v) => set("email", v)} />
          <Text id="nem" label="Értesítési e-mail" type="email" value={p.notificationEmail ?? ""} onChange={(v) => set("notificationEmail", v)}
            hint="Ha üres, az e-mail címére küldjük az értesítéseket." />
        </div>
        {error && <div className="note warn" role="alert">{error}</div>}
        <Saved ok={ok} />
        <div className="row" style={{ marginTop: 10 }}><button className="btn" type="submit" disabled={busy}>Mentés</button></div>
      </form>
    </>
  );
}
