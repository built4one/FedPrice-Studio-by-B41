import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountForm } from "@/components/account-form";
import { Page } from "@/components/page";
import { contactEmail } from "@/lib/contact";
import { signUpCode, signUpOpen } from "@/lib/server/accounts";
import { currentMember } from "@/lib/server/session";

export const metadata: Metadata = { title: "Create an account" };
export const dynamic = "force-dynamic";

export default async function SignUp() {
  if (await currentMember()) redirect("/bids");
  return (
    <Page member={null}>
      <div className="mx-auto max-w-sm py-8">
        <h1 className="text-2xl">Create an account</h1>
        {signUpOpen() ? (
          <>
            <p className="mt-2 text-soft">You get a private workspace for your company. You can invite your team later.</p>
            <AccountForm mode={{ kind: "sign-up", code: signUpCode() !== null }} button="Create account" />
            <p className="mt-6 text-[15px] text-soft">Already have one? <Link href="/sign-in">Sign in</Link>.{signUpCode() && contactEmail() && <> No access code? <a href={`mailto:${contactEmail()}?subject=FedPrice`}>Talk to us</a>.</>}</p>
          </>
        ) : <p className="mt-4">New accounts are not switched on for this site yet. You can still <Link href="/demo">try the sample bid</Link> and <Link href="/tools/rates">work out your rates</Link>.</p>}
      </div>
    </Page>
  );
}
