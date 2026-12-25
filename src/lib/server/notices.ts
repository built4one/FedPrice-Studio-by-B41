import "server-only";
import { readFile, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { gunzip, gzip } from "node:zlib";
import { eachRow, fieldText, readRow, type RawRow } from "../capture/csv";
import { agencyName, cleanTitle, dueAt, kindOf, pack, soleSource, type Notice, type NoticeDetail, type NoticeList } from "../capture/notices";
import { deepWords, plainText } from "../capture/words";
import { UserError } from "./session";

/** SAM.gov's own daily file of every active notice, listed on data.gov. It needs no key and has no call limit. */
const SOURCE = process.env.NOTICES_URL ?? "https://s3.amazonaws.com/falextracts/Contract%20Opportunities/datagov/ContractOpportunitiesFullCSV.csv";
const COLUMNS = ["NoticeId", "Title", "Sol#", "Department/Ind.Agency", "Sub-Tier", "Office", "PostedDate", "Type", "SetASideCode", "SetASide", "ResponseDeadLine", "NaicsCode", "ClassificationCode", "PopCity", "PopState", "PrimaryContactFullname", "PrimaryContactEmail", "PrimaryContactPhone", "SecondaryContactFullname", "SecondaryContactEmail", "SecondaryContactPhone", "Link", "Description"] as const;
type Column = (typeof COLUMNS)[number];
type Places = Record<Column, number>;

const PREVIEW = 240;
const DAY = 86_400_000;
/** A notice with no due date counts as open for this long after it was posted. */
const UNDATED_DAYS = 60;
/** Bump when the list's shape changes, so an old copy on disk isn't used. */
const SHAPE = 2;

interface Built {
  version: string;
  list: Buffer;
  words: Buffer;
  /** Notice id to [position, length] in the file. */
  places: Map<string, [number, number]>;
  columns: Places;
}

const zip = promisify(gzip);
const unzip = promisify(gunzip);

function placesOf(header: RawRow): Places {
  const names = header.fields.map((_, i) => fieldText(header, i).replace(/^\uFEFF|^ï»¿/, ""));
  const out = {} as Places;
  for (const c of COLUMNS) {
    out[c] = names.indexOf(c);
    if (out[c] < 0) throw new Error(`SAM.gov's file no longer has the column "${c}"`);
  }
  return out;
}

function noticeFrom(r: RawRow, c: Places, at: number): { notice: Notice; description: string } | null {
  const kind = kindOf(fieldText(r, c.Type));
  if (!kind) return null;
  const description = plainText(fieldText(r, c.Description));
  const title = cleanTitle(plainText(fieldText(r, c.Title))).slice(0, 300) || "Untitled notice";
  const posted = fieldText(r, c.PostedDate).slice(0, 16).replace(" ", "T");
  const tier = agencyName(fieldText(r, c["Sub-Tier"]));
  // Several departments file under "Departmental Offices", which says nothing about who is buying.
  const office = /^departmental offices$/i.test(tier) ? agencyName(fieldText(r, c["Department/Ind.Agency"])) : tier;
  const naics = /^\d{2,6}/.exec(fieldText(r, c.NaicsCode))?.[0] ?? "";
  return {
    description,
    notice: {
      id: fieldText(r, c.NoticeId), title, number: fieldText(r, c["Sol#"]).slice(0, 80), agency: agencyName(fieldText(r, c["Department/Ind.Agency"])), office, posted, kind, setAside: fieldText(r, c.SetASideCode).slice(0, 12), due: fieldText(r, c.ResponseDeadLine), naics, psc: fieldText(r, c.ClassificationCode).slice(0, 6),
      city: agencyName(fieldText(r, c.PopCity)).slice(0, 60), state: /^[A-Z]{2}$/.test(fieldText(r, c.PopState)) ? fieldText(r, c.PopState) : "", preview: description.slice(0, PREVIEW), sole: soleSource(`${title}. ${description}`) !== null, updates: 0, at, size: r.end - r.start,
    },
  };
}

/** Reads the whole file once and keeps what is still open, newest version of each solicitation first. */
export async function buildList(chunks: AsyncIterable<Uint8Array>, version: string, asOf: string, now = Date.now()): Promise<Built> {
  let c: Places | null = null;
  const setAsides: Record<string, string> = {};
  const open: Array<{ notice: Notice; words: string; key: string }> = [];
  await eachRow(chunks, (r, at) => {
    if (!c) {
      c = placesOf(r);
      return;
    }
    // Most rows are awards or closed notices, so look at three short fields before reading the long ones.
    if (r.fields.length < COLUMNS.length || !kindOf(fieldText(r, c.Type))) return;
    const due = dueAt(fieldText(r, c.ResponseDeadLine));
    const posted = Date.parse(`${fieldText(r, c.PostedDate).slice(0, 10)}T00:00:00Z`);
    if (due === null ? !(posted > now - UNDATED_DAYS * DAY) : due < now) return;
    const n = noticeFrom(r, c, at);
    if (!n?.notice.id) return;
    const code = n.notice.setAside;
    if (code) setAsides[code] ??= fieldText(r, c.SetASide);
    // Short or made-up numbers such as "RFQ" repeat across unrelated buys, so only a real one ties versions together.
    const number = n.notice.number.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    open.push({ notice: n.notice, words: deepWords(n.notice, n.description), key: number.length >= 8 && /\d{3}/.test(number) ? `${number}|${n.notice.office}` : n.notice.id });
  });
  if (!c) throw new Error("SAM.gov's file is empty");
  open.sort((a, b) => (a.notice.posted < b.notice.posted ? 1 : a.notice.posted > b.notice.posted ? -1 : 0));
  const newest = new Map<string, (typeof open)[number]>();
  for (const o of open) {
    const first = newest.get(o.key);
    if (first) first.notice.updates++;
    else newest.set(o.key, o);
  }
  const kept = [...newest.values()];
  const list: NoticeList = { asOf, version, setAsides, rows: kept.map((k) => pack(k.notice)) };
  const [a, b] = await Promise.all([zip(JSON.stringify(list)), zip(JSON.stringify({ version, words: kept.map((k) => k.words) }))]);
  return { version, list: a, words: b, places: new Map(kept.map((k) => [k.notice.id, [k.notice.at, k.notice.size]])), columns: c };
}

const store = globalThis as unknown as { fedpriceNotices?: { built: Built | null; checked: number; running: Promise<Built> | null } };
const state = (store.fedpriceNotices ??= { built: null, checked: 0, running: null });

async function* pieces(body: ReadableStream<Uint8Array>): AsyncGenerator<Uint8Array> {
  const reader = body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    yield value;
  }
}

const tidy = (etag: string | null) => (etag ?? "").replace(/^W\/|"/g, "").replace(/[^\w-]/g, "");

async function fresh(): Promise<Built> {
  const head = await fetch(SOURCE, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(15_000) });
  if (!head.ok) throw new Error(`SAM.gov's file answered ${head.status}`);
  const modified = Date.parse(head.headers.get("last-modified") ?? "");
  const version = `${tidy(head.headers.get("etag")) || modified}-${SHAPE}`;
  // The browser hides what has closed since the file came out, so the same file never needs reading twice.
  if (state.built?.version === version) return state.built;
  const saved = join(tmpdir(), `fedprice-notices-${version}.json.gz`);
  try {
    const s = JSON.parse((await unzip(await readFile(saved))).toString()) as { list: string; words: string; places: Array<[string, [number, number]]>; columns: Places };
    return { version, list: Buffer.from(s.list, "base64"), words: Buffer.from(s.words, "base64"), places: new Map(s.places), columns: s.columns };
  } catch {
    // Not read on this machine yet.
  }
  const r = await fetch(SOURCE, { cache: "no-store", signal: AbortSignal.timeout(110_000) });
  if (!r.ok || !r.body) throw new Error(`SAM.gov's file answered ${r.status}`);
  const built = await buildList(pieces(r.body), version, new Date(Number.isNaN(modified) ? Date.now() : modified).toISOString());
  // Written under another name first, so a second process never reads half a file.
  const part = `${saved}.${process.pid}`;
  await writeFile(part, await zip(JSON.stringify({ list: built.list.toString("base64"), words: built.words.toString("base64"), places: [...built.places], columns: built.columns }), { level: 1 })).then(() => rename(part, saved), () => undefined);
  return built;
}

/** The current list. One read of the file serves everyone who asks while it runs, and an older list is better than none. */
export async function notices(): Promise<Built> {
  if (state.built && Date.now() - state.checked < 15 * 60_000) return state.built;
  state.running ??= fresh()
    .then((b) => {
      state.built = b;
      state.checked = Date.now();
      return b;
    })
    .finally(() => (state.running = null));
  try {
    return await state.running;
  } catch (e) {
    if (state.built) return state.built;
    throw e;
  }
}

/** Longest row this will fetch. The longest in the file today is about 35 KB. */
const MAX_ROW = 400_000;

async function rowAt(at: number, size: number): Promise<RawRow | null> {
  const r = await fetch(SOURCE, { headers: { Range: `bytes=${at}-${at + size - 1}` }, cache: "no-store", signal: AbortSignal.timeout(15_000) });
  if (r.status !== 206) {
    await r.body?.cancel();
    return null;
  }
  return readRow(new Uint8Array(await r.arrayBuffer()), 0, true);
}

function detailFrom(r: RawRow, c: Places, at: number): NoticeDetail | null {
  const n = noticeFrom(r, c, at);
  if (!n) return null;
  const contact = (who: "Primary" | "Secondary") => {
    const [name, email, phone] = (["Fullname", "Email", "Phone"] as const).map((k) => fieldText(r, c[`${who}Contact${k}`]));
    // Navy offices put "Telephone: 7175550100" in the name.
    const tel = /^(?:tele)?phone\W*([\d().+ -]{7,})$/i.exec(name)?.[1];
    return { name: tel ? "" : name.slice(0, 120), email: email.slice(0, 160), phone: (phone || tel || "").trim().slice(0, 40) };
  };
  const link = fieldText(r, c.Link);
  return { ...n.notice, description: n.description.replace(/(?:\|\s*){2,}/g, " | ").slice(0, 20_000), contacts: [contact("Primary"), contact("Secondary")].filter((x) => x.name || x.email || x.phone), link: link.startsWith("https://sam.gov/") ? link : `https://sam.gov/opp/${n.notice.id}/view`, setAsideName: fieldText(r, c.SetASide), soleQuote: soleSource(`${n.notice.title}. ${n.description}`) };
}

/** Column order without reading the whole file, for a server that just started. */
async function header(): Promise<Places> {
  const r = await fetch(SOURCE, { headers: { Range: "bytes=0-4095" }, cache: "no-store", signal: AbortSignal.timeout(15_000) });
  const row = readRow(new Uint8Array((await r.arrayBuffer()).slice(0, 4096)), 0, false);
  if (!row) throw new Error("SAM.gov's file has no header");
  return placesOf(row);
}

/** One notice in full. `at` and `size` come from the list and save reading the file; they are checked, not trusted. */
export async function readNotice(id: string, at: number | null, size: number | null): Promise<NoticeDetail> {
  if (!/^[0-9a-f]{32}$/i.test(id)) throw new UserError("That notice does not exist.", 404);
  if (at !== null && size !== null && at >= 0 && size > 0 && size <= MAX_ROW) {
    const [row, columns] = await Promise.all([rowAt(at, size), state.built?.columns ?? header()]);
    if (row && row.fields.length >= COLUMNS.length && fieldText(row, columns.NoticeId) === id) {
      const d = detailFrom(row, columns, at);
      if (d) return d;
    }
  }
  // The file was replaced since the list was made, or there was no position to go by.
  const b = await notices();
  const place = b.places.get(id);
  const row = place && (await rowAt(...place));
  const d = row && fieldText(row, b.columns.NoticeId) === id ? detailFrom(row, b.columns, place[0]) : null;
  if (!d) throw new UserError("SAM.gov no longer lists this notice as open. It may be closed, cancelled or replaced by a newer version.", 404);
  return d;
}
