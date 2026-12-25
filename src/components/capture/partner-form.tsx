"use client";
import { useState } from "react";
import { Partner, Status, STATUS_LABELS } from "@/lib/capture/types";
import { Choice, Dialog, Problem, Tick } from "../fields";

export function PartnerForm({ open, start, onClose, onSave }: { open: boolean; start: Partner | null; onClose: () => void; onSave: (p: Partner) => Promise<void> }) {
  return <Dialog open={open} onClose={onClose} title={start?.company ? start.company : "Add a partner"}><Form start={start} onSave={onSave} onClose={onClose} /></Dialog>;
}

function Form({ start, onSave, onClose }: { start: Partner | null; onSave: (p: Partner) => Promise<void>; onClose: () => void }) {
  const [p, setP] = useState<Partner>(start ?? Partner.parse({ company: "?" }));
  const [name, setName] = useState(start?.company ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Partner>) => setP((x) => ({ ...x, ...patch }));
  const text = (k: "contact" | "email" | "phone" | "uei" | "cage" | "terms", label: string, max: number, type = "text") => <label className="label">{label}<input className="field" type={type} maxLength={max} value={p[k]} onChange={(e) => set({ [k]: e.target.value })} /></label>;
  return (
    <form className="mt-4 grid gap-4" onSubmit={async (e) => {
      e.preventDefault();
      if (!name.trim()) return setError("Add the company's name.");
      setBusy(true);
      try {
        await onSave({ ...p, company: name.trim() });
        onClose();
      } catch (x) {
        setError((x as Error).message);
        setBusy(false);
      }
    }}>
      <label className="label">Company<input className="field" autoFocus maxLength={160} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="label">What they sell or do<input className="field" maxLength={400} value={p.does} onChange={(e) => set({ does: e.target.value })} /></label>
      <div className="grid gap-4 sm:grid-cols-2">{text("contact", "Contact", 120)}{text("email", "Email", 160, "email")}{text("phone", "Phone", 40, "tel")}{text("terms", "Payment terms", 120)}{text("uei", "UEI", 12)}{text("cage", "CAGE code", 5)}</div>
      <Choice label="Are they a small business?" value={p.small} onChange={(small) => set({ small })} options={[{ value: "yes", name: "Yes" }, { value: "no", name: "No" }, { value: "unsure", name: "Not sure" }]} />
      <fieldset><legend className="mb-2 text-sm font-semibold">Certified as</legend><div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">{Status.options.map((s) => <Tick key={s} checked={p.statuses.includes(s)} onChange={(on) => set({ statuses: on ? [...p.statuses, s] : p.statuses.filter((x) => x !== s) })}>{STATUS_LABELS[s]}</Tick>)}</div></fieldset>
      <p className="text-sm text-soft">On a set-aside, work done by a company with the same status counts as yours. FedPrice uses this when it checks how much you can hand off.</p>
      <label className="label">Notes<textarea className="field" rows={3} maxLength={4000} value={p.notes} onChange={(e) => set({ notes: e.target.value })} /></label>
      {error && <Problem>{error}</Problem>}
      <div className="flex justify-end gap-2"><button type="button" className="btn btn-plain" onClick={onClose}>Cancel</button><button className="btn" disabled={busy}>{busy ? "Saving…" : "Save"}</button></div>
    </form>
  );
}
