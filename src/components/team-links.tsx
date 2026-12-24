"use client";
import { useState } from "react";

type Person = { id: string; name: string; email: string; role: string };

export function TeamLinks({ people, owner, me }: { people: Person[]; owner: boolean; me: string }) {
  const [link, setLink] = useState<{ url: string; label: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const make = async (body: object, label: string) => {
    setError(null);
    setCopied(false);
    const r = await fetch("/api/links", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const data = await r?.json().catch(() => null);
    if (r?.ok) setLink({ url: data.url, label });
    else setError(data?.error ?? "The link could not be created. Try again.");
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link!.url);
      setCopied(true);
    } catch {
      setError("Copying is blocked in this browser. Select the link and copy it.");
    }
  };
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
      {error && <p role="alert" className="mt-4 rounded-lg bg-bad-wash px-3 py-2 text-bad">{error}</p>}
      <ul className="panel mt-6 divide-y divide-line">
        {people.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{p.name}{p.id === me && <span className="font-normal text-soft"> (you)</span>}</p>
              <p className="truncate text-sm text-soft">{p.email}</p>
            </div>
            <span className="text-sm text-soft">{p.role === "owner" ? "Owner" : "Member"}</span>
            {owner && <button type="button" className="link-btn text-sm" onClick={() => make({ kind: "reset", userId: p.id }, `Password link for ${p.name}. It works once, for 1 day.`)}>Password link</button>}
          </li>
        ))}
      </ul>
    </>
  );
}
