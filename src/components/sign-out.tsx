"use client";

export function SignOut() {
  const go = async () => {
    await fetch("/api/auth/sign-out", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => undefined);
    location.assign("/sign-in");
  };
  return <button type="button" className="link-btn" onClick={go}>Sign out</button>;
}
