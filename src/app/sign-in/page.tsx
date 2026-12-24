import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountForm } from "@/components/account-form";
import { Page } from "@/components/page";
import { signUpOpen } from "@/lib/server/accounts";
import { accountsReady, currentMember } from "@/lib/server/session";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function SignIn() {
  if (await currentMember()) redirect("/bids");
  return (
    <Page member={null}>
      <div className="mx-auto max-w-sm py-8">
        <h1 className="text-2xl">Sign in</h1>
        {accountsReady ? (
          <>
            <AccountForm mode={{ kind: "sign-in" }} button="Sign in" />
            <p className="mt-6 text-[15px] text-soft">Forgot your password? Ask your workspace owner for a password link.{signUpOpen() && <> New here? <Link href="/sign-up">Create an account</Link>.</>}</p>
          </>
        ) : <p className="mt-4">Accounts are not switched on for this site yet. You can still <Link href="/demo">try the sample bid</Link> and <Link href="/tools/rates">work out your rates</Link>.</p>}
      </div>
    </Page>
  );
}
