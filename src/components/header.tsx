import Link from "next/link";
import type { Member } from "@/lib/server/session";
import { SignOut } from "./sign-out";

export function Mark() {
  return (
    <span className="inline-flex items-center gap-2 text-lg font-bold tracking-tight text-ink">
      {/* The price stack: pay at the base, profit on top. */}
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden><rect x="1" y="14" width="20" height="7" rx="1.5" fill="#0c5a48" /><rect x="1" y="7.5" width="14" height="5" rx="1.5" fill="#0f9bab" /><rect x="1" y="2" width="8" height="4" rx="1.5" fill="#d98e04" /></svg>
      FedPrice
    </span>
  );
}

/** Shown on every page. Signed-in people get their workspace, visitors get the way in. */
export function Header({ member, accounts, signUp }: { member: Member | null; accounts: boolean; signUp: boolean }) {
  const link = "inline-flex min-h-10 items-center text-[14px] sm:text-[15px] font-semibold text-ink no-underline hover:underline";
  return (
    <header className="border-b border-line bg-card">
      <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-x-6 px-4 py-1.5">
        <Link href={member ? "/bids" : "/"} className="mr-2 inline-flex min-h-10 items-center no-underline"><Mark /></Link>
        <nav aria-label="Main" className="order-last flex w-full flex-wrap items-center gap-x-3 max-sm:justify-between sm:order-none sm:w-auto sm:flex-1 sm:gap-x-6">
          {member ? (
            <><Link className={link} href="/find">Find work</Link><Link className={link} href="/pipeline">Pipeline</Link><Link className={link} href="/bids">Bids</Link><Link className={link} href="/rates">Rates</Link><Link className={link} href="/add-ons">Add-ons</Link><Link className={link} href="/team">Team</Link></>
          ) : (
            <><Link className={link} href="/find">Find work</Link><Link className={link} href="/pipeline">Pipeline</Link><Link className={link} href="/demo">Sample bid</Link><Link className={link} href="/tools/rates">Rates</Link><Link className={link} href="/add-ons">Add-ons</Link></>
          )}
        </nav>
        {member ? <div className="flex items-center gap-4 text-[15px]"><span className="hidden text-soft sm:inline">{member.workspace}</span><SignOut /></div> : accounts && <div className="flex items-center gap-4"><Link className={link} href="/sign-in">Sign in</Link>{signUp && <Link className="btn btn-small" href="/sign-up">Create account</Link>}</div>}
      </div>
    </header>
  );
}
