"use client";
import { useState } from "react";
import { hasSavedWork } from "./capture/saved-here";
import { Problem } from "./fields";
import { api, ApiError } from "./workspace/store";

type Mode = { kind: "sign-in" } | { kind: "sign-up"; code: boolean } | { kind: "join" | "reset"; token: string };

async function signIn(email: string, password: string): Promise<void> {
  const r = await fetch("/api/auth/sign-in/email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
  if (r.ok) return;
  throw new Error(r.status === 429 ? "Too many tries. Wait a minute, then try again." : r.status === 403 ? "Sign-in isn't set up for this web address. Whoever runs this site needs to check BETTER_AUTH_URL." : r.status < 500 ? "That email and password do not match." : "Something went wrong on our side. Try again.");
}

export function AccountForm({ mode, button }: { mode: Mode; button: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const value = (k: string) => String(form.get(k) ?? "");
    setBusy(true);
    setError(null);
    try {
      let email = value("email").trim();
      if (mode.kind === "sign-up") email = (await api<{ email: string }>("/api/sign-up", "POST", { name: value("name"), company: value("company"), email, password: value("password"), code: value("code") || undefined })).email;
      else if (mode.kind !== "sign-in") email = (await api<{ email: string }>("/api/links/accept", "POST", { token: mode.token, name: value("name"), email, password: value("password") })).email;
      await signIn(email, value("password"));
      // Someone who saved work before signing in lands where they can bring it with them.
      location.assign(hasSavedWork() ? "/pipeline" : "/bids");
    } catch (x) {
      setError(x instanceof TypeError && !(x instanceof ApiError) ? "You appear to be offline. Check your connection." : (x as Error).message);
      setBusy(false);
    }
  };
  const fresh = mode.kind === "sign-up" || mode.kind === "join";
  return (
    <form onSubmit={submit} className="mt-6 grid gap-4">
      {fresh && <label className="label">Your name<input className="field" name="name" autoComplete="name" required maxLength={120} /></label>}
      {mode.kind === "sign-up" && <label className="label">Company<input className="field" name="company" autoComplete="organization" required maxLength={160} /></label>}
      {mode.kind !== "reset" && <label className="label">Email<input className="field" name="email" type="email" autoComplete="email" required maxLength={254} /></label>}
      <label className="label">
        {mode.kind === "reset" ? "New password" : "Password"}
        <input className="field" name="password" type="password" autoComplete={mode.kind === "sign-in" ? "current-password" : "new-password"} required minLength={mode.kind === "sign-in" ? 1 : 10} maxLength={128} />
        {mode.kind !== "sign-in" && <span className="text-soft">At least 10 characters</span>}
      </label>
      {mode.kind === "sign-up" && mode.code && <label className="label">Access code<input className="field" name="code" autoComplete="off" required maxLength={100} /><span className="text-soft">We send this when you become a customer</span></label>}
      {error && <Problem>{error}</Problem>}
      <button className="btn" disabled={busy}>{busy ? "One moment…" : button}</button>
    </form>
  );
}
