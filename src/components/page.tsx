import { signUpOpen } from "@/lib/server/accounts";
import { accountsReady, currentMember, type Member } from "@/lib/server/session";
import { Header } from "./header";

/** Page frame: header, then the content at reading or full width. */
export async function Page({ children, member, wide }: { children: React.ReactNode; member?: Member | null; wide?: boolean }) {
  const who = member === undefined ? await currentMember() : member;
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-20 focus:m-2 focus:rounded focus:bg-card focus:p-2">Skip to content</a>
      <Header member={who} accounts={accountsReady} signUp={signUpOpen()} />
      <main id="main" className={wide ? "" : "mx-auto max-w-[1100px] px-4 py-8"}>{children}</main>
    </>
  );
}
