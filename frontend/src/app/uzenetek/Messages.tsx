"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { PageHead } from "@/components/ui";
import { api } from "@/lib/client-api";
import { ago, initials } from "@/lib/format";
import type { Message, Mode, Thread } from "@/lib/types";
import { useAction } from "@/lib/useAction";
import { useApi } from "@/lib/useApi";

export function Messages({ mode, partner, booking, partnerName }: {
  mode: Mode; partner: number | null; booking: number | null; partnerName: string | null;
}) {
  const router = useRouter();
  const { data: threads, reload } = useApi<Thread[]>("/api/threads");
  const [picked, setPicked] = useState<number | null>(null);
  const fromPartner = partner != null ? threads?.find((t) => t.counterpartId === partner)?.id ?? null : null;
  const selected = picked ?? fromPartner ?? (partner == null ? threads?.[0]?.id ?? null : null);
  const thread = threads?.find((t) => t.id === selected) ?? null;
  const composingNew = partner != null && threads != null && fromPartner == null && picked == null;

  return (
    <>
      <PageHead title="Üzenetek">
        {mode === "pharmacy"
          ? "Beszélgetések a helyettes gyógyszerészekkel."
          : "Beszélgetések a gyógyszertárakkal."}
      </PageHead>
      <div className="split" style={{ gridTemplateColumns: "minmax(240px,1fr) minmax(0,2fr)" }}>
        <div className="card">
          {threads == null ? <div className="empty">Betöltés…</div> : threads.length ? (
            <div className="list">
              {threads.map((t) => (
                <button key={t.id} className="li" onClick={() => setPicked(t.id)}
                  style={{ width: "100%", textAlign: "left", border: 0, cursor: "pointer", background: t.id === selected ? "var(--sky-3)" : "transparent", borderRadius: 9 }}>
                  <span className="avatar">{initials(t.counterpartName)}</span>
                  <div className="grow">
                    <div className="row between"><b>{t.counterpartName}</b>{t.unread && <span className="tag warn">új</span>}</div>
                    <div className="small muted" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.lastMessage}</div>
                    {t.lastMessageAt && <div className="tiny muted">{ago(t.lastMessageAt)}</div>}
                  </div>
                </button>
              ))}
            </div>
          ) : <div className="empty">Még nincs beszélgetése.</div>}
        </div>
        <div className="card">
          {composingNew ? (
            <>
              <h2>Új üzenet: {partnerName ?? "címzett"}</h2>
              <Composer onSend={async (body) => {
                await api("/api/threads", { body: { counterpartId: partner, body, aboutBookingId: booking } });
                await reload();
                router.refresh();
              }} />
            </>
          ) : thread ? (
            <ThreadView key={thread.id} thread={thread} booking={partner === thread.counterpartId ? booking : null}
              onSent={async () => { await reload(); router.refresh(); }} />
          ) : <div className="empty">Válasszon beszélgetést.</div>}
        </div>
      </div>
    </>
  );
}

function ThreadView({ thread, booking, onSent }: { thread: Thread; booking: number | null; onSent: () => Promise<void> }) {
  const { data: messages, reload } = useApi<Message[]>(`/api/threads/${thread.id}/messages`);
  const box = useRef<HTMLDivElement>(null);
  const router = useRouter();
  useEffect(() => { box.current?.scrollTo(0, box.current.scrollHeight); }, [messages]);
  // a szál megnyitása olvasottnak jelöli: frissítjük a menü számlálóját
  useEffect(() => { if (messages && thread.unread) router.refresh(); }, [messages, thread.unread, router]);

  return (
    <>
      <div className="row between">
        <h2 style={{ margin: 0 }}>{thread.counterpartName}</h2>
        {thread.counterpartPhone && <span className="small"><Icon name="phone" size={14} /> {thread.counterpartPhone}</span>}
      </div>
      <div className="thread" ref={box} style={{ marginTop: 12 }}>
        {messages == null ? <div className="empty">Betöltés…</div> : messages.map((m) => (
          <div key={m.id} className={"msg" + (m.mine ? " me" : "")}>
            {m.body}
            <div className="t">{ago(m.createdAt)}{m.aboutBookingId ? " · foglalással kapcsolatban" : ""}</div>
          </div>
        ))}
      </div>
      <Composer onSend={async (body) => {
        await api(`/api/threads/${thread.id}/messages`, { body: { body, aboutBookingId: booking } });
        await reload();
        await onSent();
      }} />
    </>
  );
}

function Composer({ onSend }: { onSend: (body: string) => Promise<void> }) {
  const [text, setText] = useState("");
  const { busy, error, run } = useAction();
  return (
    <form className="form" style={{ marginTop: 12 }} onSubmit={(e) => {
      e.preventDefault();
      run(() => onSend(text.trim()), () => setText(""));
    }}>
      <div className="field">
        <label className="lab" htmlFor="msg-body">Üzenet</label>
        <textarea id="msg-body" rows={3} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      {error && <div className="note warn" role="alert">{error}</div>}
      <div className="row"><button className="btn" type="submit" disabled={busy || !text.trim()}>Küldés</button></div>
    </form>
  );
}
