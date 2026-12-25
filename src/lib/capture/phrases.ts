import { WORK_KINDS } from "./work";

/** Different words offices use for the same work. A search for one finds the others, and the screen says so. */
export const SAME: string[][] = WORK_KINDS.map((w) => w.same);

/** Lower case words with one space between and around them, so a phrase can be found by its word starts. */
export const flat = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}&]+/gu, " ").trim()} `;

interface Parsed {
  groups: string[][];
  also: string[];
}
// The same few phrases are compared with every notice, so each is only taken apart once.
const parsed = new Map<string, Parsed>();
/** What was typed, as groups. Every group has to match, and any one of a group's spellings is enough. */
export function parseText(text: string): Parsed {
  const have = parsed.get(text);
  if (have) return have;
  const p = parse(text);
  if (parsed.size > 400) parsed.clear();
  parsed.set(text, p);
  return p;
}
function parse(text: string): Parsed {
  const exact = [...text.matchAll(/"([^"]+)"/g)].map((m) => flat(m[1]).trim()).filter(Boolean);
  let rest = flat(text.replace(/"[^"]*"?/g, " "));
  const groups: string[][] = exact.map((e) => [e]);
  const also: string[] = [];
  for (const same of SAME) {
    const said = same.find((s) => rest.includes(` ${s} `));
    if (!said) continue;
    rest = rest.replace(` ${said} `, "  ");
    groups.push(same);
    also.push(...same.filter((s) => s !== said));
  }
  for (const w of rest.split(" ")) if (w.length > 1 && !["and", "or", "the", "for", "of", "in", "services", "service"].includes(w)) groups.push([w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w]);
  // A search for only common words still has to mean something.
  if (!groups.length) for (const w of rest.split(" ")) if (w) groups.push([w]);
  return { groups, also };
}

/** Whether any spelling appears. The text comes from `flat`. */
export const starts = (text: string, g: string[]) => g.some((s) => text.includes(` ${s}`));
