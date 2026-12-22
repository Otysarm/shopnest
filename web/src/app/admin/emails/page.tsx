"use client";
import { CheckCircle2, Mail } from "lucide-react";

import { dateTime } from "@/lib/format";
import { useApi } from "@/lib/hooks";

type Msg = { _id: string; to: string; subject: string; text: string; kind: string; orderNumber?: string; delivered: boolean; createdAt: string };

export default function Emails() {
  const { data, loading } = useApi<{ items: Msg[] }>("/admin/emails");
  return (
    <div className="space-y-5">
      <h1 className="font-display text-3xl font-semibold">Email outbox</h1>
      <p className="text-sm text-muted">Every customer email (order confirmation, shipped, delivered) is recorded here. Set <code>SMTP_URL</code> on the API to deliver them for real; without it they stay in this outbox, which makes the demo easy to follow.</p>
      {loading ? <p className="text-muted">Loading...</p> : (
        <ul className="space-y-3">{data?.items.map((m) => (
          <li key={m._id} className="card p-4"><div className="flex flex-wrap items-center justify-between gap-2"><p className="flex items-center gap-2 font-semibold"><Mail aria-hidden className="size-4 text-muted" />{m.subject}</p>
            <span className="flex items-center gap-3 text-xs text-muted">{m.delivered && <span className="flex items-center gap-1 text-sage"><CheckCircle2 aria-hidden className="size-3.5" />Sent</span>}{dateTime(m.createdAt)}</span></div>
            <p className="mt-1 text-sm text-muted">To {m.to} &middot; {m.kind.replace("_", " ")}</p><pre className="mt-3 whitespace-pre-wrap rounded-lg bg-sand p-3 font-sans text-sm">{m.text}</pre></li>))}
          {data?.items.length === 0 && <li className="card p-10 text-center text-muted">No emails yet.</li>}</ul>)}
    </div>
  );
}
