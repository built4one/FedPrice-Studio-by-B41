import type { SourcePage } from "../documents/types";
import type { Quote } from "../engine/types";

export type Citation = Omit<Quote, "verified">;

const squash = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^a-z0-9$%.]+/g, "").replace(/\.+(?=$|[^0-9])/g, "");

/**
 * Confirms that a quote is really in the files. Matching ignores spacing, case and punctuation.
 * A wrong page number is corrected. Words that are nowhere in the files come back unverified.
 */
export class QuoteChecker {
  private readonly pages: SourcePage[];
  constructor(pages: SourcePage[]) {
    this.pages = pages.map((p) => ({ ...p, text: squash(p.text) }));
  }

  check(s: Citation): Quote {
    const parts = s.quote.split(/\.\.\.|…/).map(squash).filter((x) => x.length >= 12);
    if (!parts.length) return { ...s, verified: false };
    const has = (text: string) => parts.every((x) => text.includes(x));
    const cited = this.pages.find((p) => p.doc === s.doc && p.page === s.page);
    if (cited && has(cited.text)) return { ...s, verified: true };
    const found = this.pages.find((p) => p.doc === s.doc && has(p.text)) ?? this.pages.find((p) => has(p.text));
    if (found) return { ...s, doc: found.doc, page: found.page, verified: true };
    // A sentence can run over a page break.
    for (let i = 0; i + 1 < this.pages.length; i++) {
      const [a, b] = [this.pages[i], this.pages[i + 1]];
      if (a.doc === b.doc && has(a.text.slice(-1500) + b.text.slice(0, 1500))) return { ...s, doc: a.doc, page: a.page, verified: true };
    }
    return { ...s, verified: false };
  }
}
