"use client";
import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Close } from "./icons";

type Kind = "usd" | "percent" | "number";

const show = (v: number, kind: Kind, digits: number) => {
  const n = kind === "percent" ? v * 100 : v;
  const text = n.toLocaleString("en-US", { minimumFractionDigits: kind === "usd" ? digits : 0, maximumFractionDigits: digits });
  return kind === "usd" ? `$${text}` : kind === "percent" ? `${text}%` : text;
};
const read = (raw: string, kind: Kind): number | null => {
  const t = raw.replace(/[$,%\s]/g, "");
  if (t === "") return 0;
  if (!/^\d*\.?\d*$/.test(t) || t === ".") return null;
  return kind === "percent" ? Math.round(Number(t) * 1e6) / 1e8 : Number(t);
};

/** Shows a formatted number, lets you type a plain one, and passes on every valid keystroke so the price moves as you type. */
export function NumberField({ value, onChange, kind = "number", digits = kind === "usd" ? 2 : kind === "percent" ? 2 : 0, max, label, className = "", disabled, describedBy, blank }: { value: number; onChange: (v: number) => void; kind?: Kind; digits?: number; max?: number; label: string; className?: string; disabled?: boolean; describedBy?: string; /** Text to show in place of a zero that means "not set". */ blank?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const start = useRef(value);
  // For a percent the limit is written the way people read it: 500 means 500%.
  const fits = (v: number) => max === undefined || (kind === "percent" ? v * 100 : v) <= max;
  const bad = draft !== null && (read(draft, kind) === null || !fits(read(draft, kind)!));
  return (
    <input
      className={`field field-num ${bad ? "!border-bad !bg-bad-wash" : ""} ${className}`}
      inputMode="decimal"
      aria-label={label}
      aria-invalid={bad || undefined}
      aria-describedby={describedBy}
      disabled={disabled}
      placeholder={blank}
      value={draft ?? (blank !== undefined && value === 0 ? "" : show(value, kind, digits))}
      onFocus={(e) => {
        const n = kind === "percent" ? value * 100 : value;
        start.current = value;
        const text = n === 0 ? "" : String(Math.round(n * 1e6) / 1e6);
        const el = e.currentTarget;
        // Select at once, so a fast first key replaces the number instead of adding digits to it.
        flushSync(() => setDraft(text));
        el.select();
        // A mouse click puts the cursor back after this, so select again unless typing has started.
        requestAnimationFrame(() => {
          if (document.activeElement === el && el.value === text) el.select();
        });
      }}
      onChange={(e) => {
        setDraft(e.target.value);
        const v = read(e.target.value, kind);
        if (v !== null && fits(v)) onChange(v);
      }}
      onBlur={() => {
        // Typing 700 where 500 is the limit passes through 70. Go back to the old number, not to 70.
        if (bad) onChange(start.current);
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}

export function Choice<T extends string>({ value, onChange, options, label, disabled }: { value: T; onChange: (v: T) => void; options: Array<{ value: T; name: string }>; label: string; disabled?: boolean }) {
  const name = useId();
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="mb-1 text-sm font-semibold">{label}</legend>
      <div className="inline-flex flex-wrap rounded-lg border border-[#8d978e] bg-white p-0.5">
        {options.map((o) => (
          <label key={o.value} className={`flex min-h-8 items-center rounded-md px-3 text-[15px] has-focus-visible:outline-2 has-focus-visible:outline-accent ${value === o.value ? "bg-accent font-semibold text-white" : "text-ink hover:bg-wash"}`}>
            <input type="radio" className="sr-only" name={name} checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Tick({ checked, onChange, children, disabled }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <label className="flex items-start gap-2.5 text-[15px]">
      <input type="checkbox" className="mt-0.5" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

export function Dialog({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose} onClick={(e) => e.target === e.currentTarget && onClose()} className={`m-auto w-[calc(100vw-2rem)] rounded-xl bg-card p-0 text-ink shadow-xl ${wide ? "max-w-3xl" : "max-w-xl"}`}>
      {open && (
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 id={id} className="text-xl">{title}</h2>
            <button type="button" className="-m-2 p-2 text-soft hover:text-ink" onClick={onClose} aria-label="Close"><Close /></button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function Problem({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="rounded-lg bg-bad-wash px-3 py-2 text-[15px] text-bad">{children}</p>;
}
