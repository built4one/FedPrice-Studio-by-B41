"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Person } from "@/lib/server/team";
import { Dialog, Problem } from "./fields";
import { api } from "./workspace/store";

export function TeamLinks({ people, owner, me }: { people: Person[]; owner: boolean; me: string }) {
  const router = useRouter();
  const [link, setLink] = useState<{ url: string; label: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [remove, setRemove] = useState<Person | null>(null);
  const run = (fn: () => Promise<unknown>) => {
    setError(null);
    return fn().then(() => true, (e: Error) => (setError(e.message), false));
  };
  const make = (body: object, label: string) => run(async () => {
    setCopied(false);
    setLink({ url: (await api<{ url: string }>("/api/links", "POST", body)).url, label });
  });
  const copy = () => navigator.clipboard.writeText(link!.url).then(() => setCopied(true), () => setError("Copying is blocked in this browser. Select the link and copy it."));
  return (
    <>
      {owner && <button type="button" className="btn mt-5" onClick={() => make({ kind: "join" }, "Invite link. It works once, for 7 days.")}>Create invite link</button>}
      {link && (
        <div className="panel mt-4 p-4">
          <p className="text-sm text-soft">{link.label} Send it only to the person it is for.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <input className="field max-w-xl flex-1" readOnly value={link.url} aria-label="Link" onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className="btn btn-plain" onClick={copy}>{copied ? "Copied" : "Copy"}</button>
          </div>
        </div>
      )}
      {error && !remove && <div className="mt-4"><Problem>{error}</Problem></div>}
      <ul className="panel mt-6 divide-y divide-line">
        {people.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
            <div className="min-w-48 flex-1">
              <p className="font-semibold">{p.name}{p.id === me && <span className="font-normal text-soft"> (you)</span>}</p>
              <p className="truncate text-sm text-soft">{p.email}</p>
            </div>
            {owner && p.id !== me ? (
              <select className="field field-small !w-auto" aria-label={`Role of ${p.name}`} value={p.role} onChange={(e) => void run(() => api(`/api/team/${p.id}`, "PUT", { role: e.target.value })).then(() => router.refresh())}><option value="member">Member</option><option value="owner">Owner</option></select>
            ) : <span className="text-sm text-soft">{p.role === "owner" ? "Owner" : "Member"}</span>}
            {owner && <button type="button" className="link-btn text-sm" onClick={() => make({ kind: "reset", userId: p.id }, `Password link for ${p.name}. It works once, for 1 day.`)}>Password link</button>}
            {owner && p.id !== me && <button type="button" className="link-btn text-sm !text-bad" onClick={() => setRemove(p)}>Remove</button>}
          </li>
        ))}
      </ul>
      <Dialog open={remove !== null} onClose={() => setRemove(null)} title={`Remove ${remove?.name ?? ""}?`}>
        <p className="mt-2">They are signed out right away and can&apos;t open anything here. Their name stays on the bids they worked on.</p>
        {error && <div className="mt-3"><Problem>{error}</Problem></div>}
        <div className="mt-5 flex justify-end gap-2"><button type="button" className="btn btn-plain" onClick={() => setRemove(null)}>Keep</button><button type="button" className="btn !bg-bad" onClick={() => void run(() => api(`/api/team/${remove!.id}`, "DELETE")).then((ok) => { if (ok) { setRemove(null); router.refresh(); } })}>Remove</button></div>
      </Dialog>
    </>
  );
}
