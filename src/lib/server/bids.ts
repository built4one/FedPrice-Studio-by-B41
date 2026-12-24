import "server-only";
import type { PoolClient } from "pg";
import { calculate } from "../engine/calculate";
import { Bid } from "../engine/types";
import { NEXT, STATUS_NAMES, type Status } from "../status";
import { query, transaction } from "./db";
import { UserError, type Member } from "./session";

export interface BidRow {
  id: string;
  title: string;
  dueDate: string | null;
  status: Status;
  total: number;
  updatedAt: string;
  updatedBy: string | null;
}
export interface SavedBid {
  id: string;
  rev: number;
  status: Status;
  doc: Bid;
}
export interface VersionRow {
  n: number;
  label: string;
  total: number;
  by: string | null;
  at: string;
}
export interface ActivityRow {
  what: string;
  by: string | null;
  at: string;
}

const UUID = /^[0-9a-f-]{36}$/i;
const checkId = (id: string) => {
  if (!UUID.test(id)) throw new UserError("That bid does not exist.", 404);
};
const gone = () => new UserError("That bid does not exist, or it was deleted.", 404);
const titleOf = (doc: Bid) => doc.basics.title.trim() || "Untitled bid";
const dateOf = (doc: Bid) => (/^\d{4}-\d{2}-\d{2}$/.test(doc.basics.dueDate ?? "") ? doc.basics.dueDate : null);
const log = (c: PoolClient, bid: string, m: Member, what: string) => c.query("insert into app.activity (bid_id, user_id, what) values ($1, $2, $3)", [bid, m.userId, what]);

export async function listBids(m: Member): Promise<BidRow[]> {
  const rows = await query<{ id: string; title: string; due: string | null; status: Status; total: string; updated_at: Date | string; by: string | null }>(
    `select b.id, b.title, to_char(b.due_date, 'YYYY-MM-DD') as due, b.status, b.total::text as total, b.updated_at, u.name as by from app.bid b left join app."user" u on u.id = b.updated_by
     where b.workspace_id = $1 and b.deleted_at is null order by b.updated_at desc limit 500`,
    [m.workspaceId],
  );
  return rows.map((r) => ({ id: r.id, title: r.title, dueDate: r.due, status: r.status, total: Number(r.total), updatedAt: new Date(r.updated_at).toISOString(), updatedBy: r.by }));
}

export async function createBid(m: Member, doc: Bid): Promise<string> {
  return transaction(async (c) => {
    const r = await c.query<{ id: string }>("insert into app.bid (workspace_id, title, due_date, total, doc, created_by, updated_by) values ($1, $2, $3, $4, $5, $6, $6) returning id", [m.workspaceId, titleOf(doc), dateOf(doc), calculate(doc).total.price, JSON.stringify(doc), m.userId]);
    await log(c, r.rows[0].id, m, "Created the bid");
    return r.rows[0].id;
  });
}

export async function readBid(m: Member, id: string): Promise<SavedBid> {
  checkId(id);
  const [r] = await query<{ rev: number; status: Status; doc: unknown }>("select rev, status, doc from app.bid where id = $1 and workspace_id = $2 and deleted_at is null", [id, m.workspaceId]);
  if (!r) throw gone();
  return { id, rev: r.rev, status: r.status, doc: Bid.parse(r.doc) };
}

/** Saves only if nobody else saved since this copy was opened. */
export async function saveBid(m: Member, id: string, rev: number, doc: Bid): Promise<number> {
  checkId(id);
  const [r] = await query<{ rev: number }>(
    "update app.bid set doc = $4, title = $5, due_date = $6, total = $7, rev = rev + 1, updated_by = $8, updated_at = now() where id = $1 and workspace_id = $2 and rev = $3 and status = 'draft' and deleted_at is null returning rev",
    [id, m.workspaceId, rev, JSON.stringify(doc), titleOf(doc), dateOf(doc), calculate(doc).total.price, m.userId],
  );
  if (r) return r.rev;
  const now = await readBid(m, id);
  if (now.status !== "draft") throw new UserError(`This bid is ${STATUS_NAMES[now.status].toLowerCase()}, so it can't be changed. Reopen it first.`, 423);
  throw new UserError("Someone else saved this bid while you had it open. Reload to see their version.", 409);
}

/** Hides the bid but keeps the row. Once a price is approved, only an owner can delete it. */
export async function deleteBid(m: Member, id: string): Promise<void> {
  checkId(id);
  const rows = await query("update app.bid set deleted_at = now(), updated_by = $3 where id = $1 and workspace_id = $2 and (status = 'draft' or $4) and deleted_at is null returning id", [id, m.workspaceId, m.userId, m.role === "owner"]);
  if (rows.length) return;
  await readBid(m, id);
  throw new UserError("Only a workspace owner can delete a bid after its price is approved.", 403);
}

async function addVersion(c: PoolClient, m: Member, id: string, label: string): Promise<number> {
  // The row lock makes two people saving a version at once get different numbers.
  const b = await c.query<{ doc: unknown; total: string }>("select doc, total::text as total from app.bid where id = $1 and workspace_id = $2 and deleted_at is null for update", [id, m.workspaceId]);
  if (!b.rows[0]) throw gone();
  const v = await c.query<{ n: number }>("insert into app.bid_version (bid_id, n, label, total, doc, created_by) select $1, coalesce(max(n), 0) + 1, $2, $3, $4, $5 from app.bid_version where bid_id = $1 returning n", [id, label, b.rows[0].total, JSON.stringify(b.rows[0].doc), m.userId]);
  return v.rows[0].n;
}

export async function saveVersion(m: Member, id: string, label: string): Promise<number> {
  checkId(id);
  return transaction(async (c) => {
    const n = await addVersion(c, m, id, label);
    await log(c, id, m, `Saved version ${n}: ${label}`);
    return n;
  });
}

export async function readVersion(m: Member, id: string, n: number): Promise<Bid> {
  checkId(id);
  const [r] = await query<{ doc: unknown }>("select v.doc from app.bid_version v join app.bid b on b.id = v.bid_id where v.bid_id = $1 and v.n = $2 and b.workspace_id = $3 and b.deleted_at is null", [id, n, m.workspaceId]);
  if (!r) throw new UserError("That version does not exist.", 404);
  return Bid.parse(r.doc);
}

export async function readHistory(m: Member, id: string): Promise<{ versions: VersionRow[]; activity: ActivityRow[] }> {
  checkId(id);
  const [versions, activity] = await Promise.all([
    query<{ n: number; label: string; total: string; by: string | null; created_at: Date | string }>(`select v.n, v.label, v.total::text as total, u.name as by, v.created_at from app.bid_version v join app.bid b on b.id = v.bid_id left join app."user" u on u.id = v.created_by where v.bid_id = $1 and b.workspace_id = $2 order by v.n desc limit 200`, [id, m.workspaceId]),
    query<{ what: string; by: string | null; at: Date | string }>(`select a.what, u.name as by, a.at from app.activity a join app.bid b on b.id = a.bid_id left join app."user" u on u.id = a.user_id where a.bid_id = $1 and b.workspace_id = $2 order by a.id desc limit 50`, [id, m.workspaceId]),
  ]);
  return { versions: versions.map((v) => ({ n: v.n, label: v.label, total: Number(v.total), by: v.by, at: new Date(v.created_at).toISOString() })), activity: activity.map((a) => ({ what: a.what, by: a.by, at: new Date(a.at).toISOString() })) };
}

/** Moves a bid along. Approval belongs to owners, locks the bid and keeps a copy of exactly what was approved. */
export async function setStatus(m: Member, id: string, to: Status, rev: number): Promise<{ status: Status; rev: number }> {
  checkId(id);
  return transaction(async (c) => {
    const b = await c.query<{ status: Status; rev: number }>("select status, rev from app.bid where id = $1 and workspace_id = $2 and deleted_at is null for update", [id, m.workspaceId]);
    const now = b.rows[0];
    if (!now) throw gone();
    if (now.rev !== rev) throw new UserError("Someone else saved this bid while you had it open. Reload before you change its status.", 409);
    if (!NEXT[now.status].includes(to)) throw new UserError(`A bid that is ${STATUS_NAMES[now.status].toLowerCase()} can't move to ${STATUS_NAMES[to].toLowerCase()}.`);
    if ((to === "approved" || to === "draft") && m.role !== "owner") throw new UserError(to === "approved" ? "Only a workspace owner can approve a price." : "Only a workspace owner can reopen an approved price.", 403);
    if (to === "approved") {
      const n = await addVersion(c, m, id, "Approved price");
      await log(c, id, m, `Approved the price as version ${n}`);
    } else await log(c, id, m, to === "draft" ? "Reopened the bid for changes" : `Marked the bid as ${STATUS_NAMES[to].toLowerCase()}`);
    const r = await c.query<{ rev: number }>("update app.bid set status = $2, rev = rev + 1, updated_by = $3, updated_at = now() where id = $1 returning rev", [id, to, m.userId]);
    return { status: to, rev: r.rows[0].rev };
  });
}
