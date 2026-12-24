import type { Metadata } from "next";
import Link from "next/link";
import { AccountForm } from "@/components/account-form";
import { Page } from "@/components/page";
import { readLink } from "@/lib/server/links";
import { accountsReady } from "@/lib/server/session";

export const metadata: Metadata = { title: "Welcome", robots: { index: false } };

export default async function Welcome({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const link = accountsReady ? await readLink(token) : null;
  return (
    <Page member={null}>
      <div className="mx-auto max-w-sm py-8">
        {!link ? (
          <><h1 className="text-2xl">This link no longer works</h1><p className="mt-3">It has expired or was already used. Ask your workspace owner for a new one, or <Link href="/sign-in">sign in</Link>.</p></>
        ) : link.kind === "join" ? (
          <><h1 className="text-2xl">Create your account</h1><p className="mt-2 text-soft">You are joining {link.workspace}.</p><AccountForm mode={{ kind: "join", token }} button="Create account" /></>
        ) : (
          <><h1 className="text-2xl">Set a new password</h1><p className="mt-2 text-soft">For {link.email}</p><AccountForm mode={{ kind: "reset", token }} button="Save password" /></>
        )}
      </div>
    </Page>
  );
}
