const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", ndash: "–", mdash: "—", bull: "•" };

/** Notice text without markup. Line breaks stay, because they are the only structure most notices have. */
export function plainText(raw: string): string {
  if (!raw) return "";
  const s = /<\/?[a-z][^>]*>/i.test(raw) ? raw.replace(/<(?:br|\/p|\/div|\/li|\/tr)\b[^>]*>/gi, "\n").replace(/<\/?[a-z][^>]*>/gi, " ") : raw;
  return s
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? m;
      const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return n > 31 && n < 0x110000 ? String.fromCodePoint(n) : " ";
    })
    .replace(/\r/g, "")
    .replace(/[*_=-]{5,}/g, " ")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Words in nearly every notice. Searching for them tells you nothing, and they are half the size of the list.
const COMMON = new Set("the and for with this that from are will shall not any all has have been may can must their which such other than its into per was were our you your they them these those also only each upon under over within herein thereof submit submitted submission submitting considered notice responsible received provided provide available specifications government drawings sources number quote quotes quotation quotations via requirements requirement copies award awarded electronically items item solicitation information issued required point contract contracts contractor contracting timely system business request performance email following one two date include includes included including small acquisition total technical time part please applicable accordance hard procurement proposal proposals orders order code use until link offeror offerors interested parties party federal regulation response responses responding respond deadline far dfars www http https gov com sam html pdf day days there when where who what how does did but about after before between both during more most same should would could then than being because through against".split(" "));

const token = /[a-z0-9][a-z0-9&-]*[a-z0-9]/g;
export const tokens = (s: string): string[] => s.toLowerCase().match(token) ?? [];

/** Words from the full text that the title and preview don't already show, so a search reaches the whole notice. */
export function deepWords(n: { title: string; preview: string; number: string }, description: string): string {
  const seen = new Set(tokens(`${n.title} ${n.preview} ${n.number}`));
  const out: string[] = [];
  for (const w of tokens(description.slice(n.preview.length, 12_000).replace(/https?:\S+|\S+@\S+/g, " "))) {
    // Bare numbers are dates and phone numbers. A mix of letters and digits can be an old contract number.
    if (w.length < 3 || w.length > 24 || seen.has(w) || COMMON.has(w) || /^[\d-]+$/.test(w)) continue;
    seen.add(w);
    out.push(w);
  }
  return out.sort().join(" ");
}
