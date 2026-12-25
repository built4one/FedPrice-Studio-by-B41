import Link from "next/link";
import { redirect } from "next/navigation";
import { Reasons } from "@/components/capture/bits";
import { HourCalculator } from "@/components/hour-calculator";
import { levelStyle } from "@/components/level";
import { Page } from "@/components/page";
import { Receipt } from "@/components/workspace/receipt";
import { fit } from "@/lib/capture/fit";
import { Profile, STATUS_LABELS } from "@/lib/capture/types";
import { runChecks } from "@/lib/checks/run";
import { contactEmail } from "@/lib/contact";
import { calculate } from "@/lib/engine/calculate";
import { levers } from "@/lib/engine/solve";
import { usd } from "@/lib/format";
import { SAMPLE_RATES, sampleBid } from "@/lib/sample";
import { signUpOpen } from "@/lib/server/accounts";
import { currentMember } from "@/lib/server/session";

export const dynamic = "force-dynamic";

// Everything shown below the fold is worked out from the sample bid by the same code the product runs.
const bid = sampleBid();
const result = calculate(bid);
const target = Math.round((result.total.price * 0.95) / 10_000) * 10_000;

const SAMPLE_PROFILE = Profile.parse({ naics: [bid.basics.naics.slice(0, 4)], small: "yes", receipts: 6_000_000, statuses: bid.basics.setAside === "none" || bid.basics.setAside === "small" ? [] : [bid.basics.setAside] });
const ASIDE = { none: "NONE", small: "SBA", "8a": "8A", hubzone: "HZC", sdvosb: "SDVOSBC", wosb: "WOSB" }[bid.basics.setAside];

export default async function Home() {
  if (await currentMember()) redirect("/bids");
  const match = fit(SAMPLE_PROFILE, { setAside: ASIDE, naics: bid.basics.naics, state: bid.basics.state ?? "", kind: "solicitation", due: new Date(Date.now() + 26 * 86_400_000).toISOString().slice(0, 10), sole: false });
  const checks = runChecks(bid, result);
  const shown = [...checks.filter((c) => c.level !== "pass").slice(0, 3), ...checks.filter((c) => c.level === "pass").slice(0, 1)];
  const options = levers(bid, target).slice(0, 3);
  const open = signUpOpen();
  const contact = contactEmail();
  return (
    <Page member={null} wide>
      <div className="mx-auto grid max-w-[1180px] items-center gap-10 px-4 pt-10 pb-14 lg:grid-cols-[1fr_470px] lg:pt-16">
        <div>
          <h1 className="text-[2.3rem] leading-[1.1] sm:text-5xl">Find the right federal bid. Price it right.</h1>
          <p className="mt-5 max-w-xl text-lg text-soft">Enter your website and FedPrice picks the open contracts worth a look for your company. Then it builds the price with you, shows how every number was made, and catches what a contracting officer would question.</p>
          <form action="/find" role="search" className="mt-7 flex max-w-xl gap-2">
            <input type="search" name="q" className="field !min-h-12 !text-lg" aria-label="Your website, or what your company does" placeholder="yourcompany.com" maxLength={200} />
            <button className="btn !min-h-12 !px-5 !text-base">Find work</button>
          </form>
          <p className="mt-2 text-sm text-soft">Or type what you do, such as janitorial or help desk.</p>
          <p className="mt-4 text-[15px]">Already have a solicitation? <Link href="/demo">Try the sample bid</Link> or <Link href="/tools/rates">work out your rates</Link>. No account needed.</p>
        </div>
        <HourCalculator example={SAMPLE_RATES} />
      </div>

      <div className="border-y border-line bg-card">
        <div className="mx-auto grid max-w-[1180px] gap-8 px-4 py-12 md:grid-cols-2">
          <div>
            <h2 className="text-2xl">If pricing is one of your many jobs</h2>
            <p className="mt-3 text-[17px]">You don&apos;t need to know what a wrap rate is. FedPrice asks for things you do know: who does the work, what you pay them, what your company spends in a year. It works out the rest and says what each part means.</p>
          </div>
          <div>
            <h2 className="text-2xl">If you run a pricing department</h2>
            <p className="mt-3 text-[17px]">Keep the workbook, lose the version chaos. Your team works in one place, approvals lock the price, and you can see what moved it since any saved version. Every file exports to Excel with working formulas.</p>
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-[1180px] gap-16 px-4 py-14">
        <Feature title="It tells you which ones are worth your time" text="Give it your website, or say what you do. FedPrice checks each notice against its own small business limit, the set-aside, your industries and the days left, and gives you the reasons. When SAM.gov moves a due date or changes who can bid, your pipeline says so.">
          <div className="panel p-5">
            <p className="font-semibold">{bid.basics.title}</p>
            <p className="text-sm text-soft">Sample notice, for a small {SAMPLE_PROFILE.statuses.map((s) => STATUS_LABELS[s]).join(" and ")} company</p>
            <p className="mt-3 font-semibold text-accent">{match.label}</p>
            <div className="mt-1.5"><Reasons list={match.reasons} /></div>
          </div>
        </Feature>
        <Feature title="Then it reads the solicitation" text="Add the PDF, Word and Excel files. FedPrice pulls out the dates, option years, line items, estimated hours, amounts everyone must use, and the clauses that change your price. Each one links to the page it came from, and nothing goes in until you say so. Files are read on your computer, not uploaded.">
          <ul className="panel divide-y divide-line">
            {bid.requirements.slice(0, 4).map((q) => <li key={q.id} className="px-4 py-3 text-[15px]">{q.text}<span className="block text-sm text-soft">{q.source ? `Page ${q.source.page} of the sample solicitation` : ""}</span></li>)}
          </ul>
        </Feature>
        <Feature title="Every number shows its work" text="Open any person or purchase and see each step from pay to price, for each year. When someone asks where a rate came from, you have the answer.">
          <Receipt bid={bid} result={result} lineId="l1" />
        </Feature>
        <Feature title="It looks for what a reviewer would question" text="Pay below market for the job, hours nobody explained, a set-aside limit you're about to break, an extension you forgot to price. Each comes in plain English with the rule it's based on.">
          <ul className="panel divide-y divide-line">
            {shown.map((c) => (
              <li key={c.id} className="flex gap-3 px-4 py-3"><span className={`mt-0.5 ${levelStyle[c.level].color}`}>{levelStyle[c.level].icon}</span><div><p className="font-semibold"><span className="sr-only">{levelStyle[c.level].name}: </span>{c.title}</p><p className="text-[15px] text-soft">{c.detail}</p></div></li>
            ))}
          </ul>
        </Feature>
        <Feature title="Need a lower number? See what it takes" text={`Type the price you want to reach. FedPrice shows what each change would have to be on its own, and what it would cost you. Here, the ${usd(result.total.price)} sample bid is trying to get to ${usd(target)}.`}>
          <ul className="grid gap-3">
            {options.map((o) => <li key={o.id} className="panel p-4"><p className="font-semibold">{o.name}</p><p className="text-[15px]">{o.change}</p><p className="mt-1 text-sm text-soft">{o.consequence}</p></li>)}
          </ul>
        </Feature>
        <div>
          <h2 className="text-2xl">Then it writes the files you send</h2>
          <dl className="mt-5 grid gap-x-8 gap-y-6 sm:grid-cols-3">
            {[["Cost build-up in Excel", "Every step from pay to price, with formulas the contracting officer can follow."], ["Prices only in Excel", "For a prime contractor. Your pay and indirect rates are not in the file at all."], ["Price narrative in Word", "Your method, assumptions and reasons, with a table of where each instruction is met."]].map(([a, b]) => <div key={a} className="border-t-2 border-ink pt-3"><dt className="font-semibold">{a}</dt><dd className="mt-1 text-soft">{b}</dd></div>)}
          </dl>
        </div>
      </div>

      <div className="border-t border-line bg-card">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-center gap-x-8 gap-y-4 px-4 py-10">
          <p className="min-w-72 flex-1 text-xl font-semibold">See what is open for your kind of work today.</p>
          <Link className="btn !min-h-12 !px-5 !text-base" href="/find">Find work</Link>
          <Link className="btn btn-plain !min-h-12 !px-5 !text-base" href="/demo">Try the sample bid</Link>
          {open && <Link className="btn btn-plain !min-h-12 !px-5 !text-base" href="/sign-up">Create an account</Link>}
          {contact && <a className="btn btn-plain !min-h-12 !px-5 !text-base" href={`mailto:${contact}?subject=FedPrice`}>Talk to us</a>}
        </div>
      </div>
      <footer className="mx-auto max-w-[1180px] px-4 py-8 text-sm text-soft">
        <p>FedPrice is an independent tool. It is not part of the U.S. Government, and it doesn&apos;t replace advice from your accountant or lawyer.</p>
      </footer>
    </Page>
  );
}

function Feature({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <section className="grid items-start gap-x-14 gap-y-5 md:grid-cols-[2fr_3fr]">
      <div><h2 className="text-2xl">{title}</h2><p className="mt-3 text-[17px] text-soft">{text}</p></div>
      <div>{children}</div>
    </section>
  );
}
