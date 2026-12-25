const QUOTE = 0x22;
const COMMA = 0x2c;
const NEWLINE = 0x0a;

/** One complete CSV row: where each field's text sits in `bytes`, quotes left out. */
export interface RawRow {
  bytes: Uint8Array;
  start: number;
  end: number;
  fields: Array<[number, number]>;
}

/** Reads the row that starts at `from`, or returns null when the bytes stop before the row does. */
export function readRow(bytes: Uint8Array, from: number, last: boolean): RawRow | null {
  const fields: Array<[number, number]> = [];
  let p = from;
  for (;;) {
    if (bytes[p] === QUOTE) {
      const start = ++p;
      for (;;) {
        p = bytes.indexOf(QUOTE, p);
        if (p < 0) return null;
        if (p + 1 >= bytes.length && !last) return null;
        if (bytes[p + 1] !== QUOTE) break;
        p += 2;
      }
      fields.push([start, p]);
      p++;
    } else {
      const start = p;
      while (p < bytes.length && bytes[p] !== COMMA && bytes[p] !== NEWLINE) p++;
      if (p >= bytes.length && !last) return null;
      fields.push([start, bytes[p - 1] === 0x0d && bytes[p] !== COMMA ? p - 1 : p]);
    }
    if (bytes[p] === 0x0d) p++;
    if (bytes[p] === COMMA) p++;
    else if (bytes[p] === NEWLINE) return { bytes, start: from, end: p + 1, fields };
    else if (p >= bytes.length) return last ? { bytes, start: from, end: p, fields } : null;
    else {
      // A stray character after a closing quote. Skip to the next separator instead of losing the file.
      while (p < bytes.length && bytes[p] !== COMMA && bytes[p] !== NEWLINE) p++;
      if (bytes[p] === NEWLINE) return { bytes, start: from, end: p + 1, fields };
      if (p >= bytes.length) return last ? { bytes, start: from, end: p, fields } : null;
      p++;
    }
  }
}

const decoder = new TextDecoder("windows-1252");
/** A field as text. SAM.gov's file is Windows-1252, and turns apostrophes it can't store into "¿". */
export const fieldText = (r: RawRow, i: number): string => {
  const f = r.fields[i];
  if (!f || f[0] === f[1]) return "";
  return decoder.decode(r.bytes.subarray(f[0], f[1])).replaceAll('""', '"').replace(/(\p{L})(?:¿|\u00ef\u00bf\u00bd|\?\?\?)(s|t|re|ve|ll|d|m)\b/gu, "$1’$2").replace(/ (?:¿|\u00ef\u00bf\u00bd) /g, " – ").trim();
};

/** Hands over every row with its position in the whole file. Memory stays at about one chunk. */
export async function eachRow(chunks: AsyncIterable<Uint8Array>, row: (r: RawRow, at: number) => void): Promise<void> {
  let held = new Uint8Array(0);
  let base = 0;
  let waiting: Uint8Array[] = [];
  let size = 0;
  const drain = (last: boolean) => {
    const bytes = new Uint8Array(held.length + size);
    bytes.set(held);
    let to = held.length;
    for (const w of waiting) {
      bytes.set(w, to);
      to += w.length;
    }
    waiting = [];
    size = 0;
    let p = 0;
    while (p < bytes.length) {
      const r = readRow(bytes, p, last);
      if (!r) break;
      row(r, base + p);
      p = r.end;
    }
    held = bytes.slice(p);
    base += p;
  };
  for await (const c of chunks) {
    waiting.push(c);
    size += c.length;
    // Joining a few megabytes at a time keeps long rows from being scanned over and over.
    if (size > 4_000_000) drain(false);
  }
  drain(true);
}
