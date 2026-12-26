import "server-only";
import { withLog } from "../capture/plan";
import { bidFrom } from "../capture/to-bid";
import { emptyProfile, Opportunity, Partner, Profile, type BidLink, type Saved, type SavedOpportunity } from "../capture/types";
import type { Bid } from "../engine/types";
import { createBid, deleteBid } from "./bids";
import { query, transaction } from "./db";
import { listRates } from "./rates";
import { UserError, type Member } from "./session";

const UUID = /^[0-9a-f-]{36}$/i;
const checkId = (id: string, what: string) => {
  if (!UUID.test(id)) throw new UserError(`That ${what} does not exist.`, 404);
};
const stale = (what: string) => new UserError(`Someone else changed this ${what} while you had it open. Reload to see their version.`, 409);
const when = (d: Date | string) => new Date(d).toISOString();

export async function readProfile(m: Member): Promise<{ rev: number; doc: Profile }> {
  const [r] = await query<{ rev: number; doc: unknown }>("select rev, doc from app.profile where workspace_id = $1", [m.workspaceId]);
  return r ? { rev: r.rev, doc: Profile.parse(r.doc) } : { rev: 0, doc: emptyProfile() };
}
export async function saveProfile(m: Member, rev: number, doc: Profile): Promise<number> {
  const [r] = await query<{ rev: number }>(
    `insert into app.profile (workspace_id, doc, updated_by) values ($1, $2, $3)
     on conflict (workspace_id) do update set doc = excluded.doc, rev = app.profile.rev + 1, updated_by = excluded.updated_by, updated_at = now() where app.profile.rev = $4
     returning rev`,
    [m.workspaceId, JSON.stringify(doc), m.userId, rev],
  );
  if (!r) throw stale("company profile");
  return r.rev;
}

interface OpportunityDb {
  id: string;
  rev: number;
  doc: unknown;
  updated_at: Date | string;
  bid_id: string | null;
  bid_status: BidLink["status"] | null;
  bid_total: string | null;
}
const FIELDS = "o.id, o.rev, o.updated_at, b.id as bid_id, b.status as bid_status, b.total::text as bid_total";
// A deleted bid stays in the table, so the link has to check for that.
const FROM = "from app.opportunity o left join app.bid b on b.id = o.bid_id and b.deleted_at is null";
const toSaved = (r: OpportunityDb): SavedOpportunity => ({ id: r.id, rev: r.rev, doc: Opportunity.parse(r.doc), updatedAt: when(r.updated_at), bid: r.bid_id ? { id: r.bid_id, status: r.bid_status!, total: Number(r.bid_total) } : null });

/** Everything in the pipeline, without the long notice texts. */
export async function listOpportunities(m: Member): Promise<SavedOpportunity[]> {
  return (await query<OpportunityDb>(`select ${FIELDS}, o.doc #- '{facts,description}' #- '{log}' as doc ${FROM} where o.workspace_id = $1 and o.deleted_at is null order by o.updated_at desc limit 1000`, [m.workspaceId])).map(toSaved);
}
export async function readOpportunity(m: Member, id: string): Promise<SavedOpportunity> {
  checkId(id, "opportunity");
  const [r] = await query<OpportunityDb>(`select ${FIELDS}, o.doc ${FROM} where o.id = $1 and o.workspace_id = $2 and o.deleted_at is null`, [id, m.workspaceId]);
  if (!r) throw new UserError("That opportunity does not exist, or it was removed.", 404);
  return toSaved(r);
}
/** Saves an opportunity, with the bid someone priced for it before signing in. A notice the company already saved gives back theirs. */
export async function addOpportunity(m: Member, doc: Opportunity, bid?: Bid): Promise<{ id: string; existing: boolean }> {
  const [r] = await query<{ id: string }>("insert into app.opportunity (workspace_id, notice_id, doc, created_by, updated_by) values ($1, $2, $3, $4, $4) on conflict (workspace_id, notice_id) where deleted_at is null and notice_id is not null do nothing returning id", [m.workspaceId, doc.facts.noticeId, JSON.stringify(withLog(null, { ...doc, log: [] }, m.name)), m.userId]);
  if (r) {
    if (bid) await query("update app.opportunity set bid_id = $3 where id = $1 and workspace_id = $2", [r.id, m.workspaceId, await createBid(m, bid)]);
    return { id: r.id, existing: false };
  }
  const [old] = await query<{ id: string }>("select id from app.opportunity where workspace_id = $1 and notice_id = $2 and deleted_at is null", [m.workspaceId, doc.facts.noticeId]);
  if (!old) throw new Error("the opportunity was neither added nor found");
  return { id: old.id, existing: true };
}
export async function saveOpportunity(m: Member, id: string, rev: number, doc: Opportunity): Promise<{ rev: number; doc: Opportunity }> {
  checkId(id, "opportunity");
  return transaction(async (c) => {
    const old = await c.query<{ rev: number; doc: unknown }>("select rev, doc from app.opportunity where id = $1 and workspace_id = $2 and deleted_at is null for update", [id, m.workspaceId]);
    if (!old.rows[0]) throw new UserError("That opportunity does not exist, or it was removed.", 404);
    if (old.rows[0].rev !== rev) throw stale("opportunity");
    const next = withLog(Opportunity.parse(old.rows[0].doc), doc, m.name);
    if (next.facts.noticeId) {
      const twin = await c.query("select 1 from app.opportunity where workspace_id = $1 and notice_id = $2 and id <> $3 and deleted_at is null", [m.workspaceId, next.facts.noticeId, id]);
      if (twin.rows.length) throw new UserError("Your company already saved that notice as another opportunity.", 409);
    }
    const r = await c.query<{ rev: number }>("update app.opportunity set doc = $2, notice_id = $3, rev = rev + 1, updated_by = $4, updated_at = now() where id = $1 returning rev", [id, JSON.stringify(next), next.facts.noticeId, m.userId]);
    return { rev: r.rows[0].rev, doc: next };
  });
}
export async function removeOpportunity(m: Member, id: string): Promise<void> {
  checkId(id, "opportunity");
  const rows = await query("update app.opportunity set deleted_at = now(), updated_by = $3 where id = $1 and workspace_id = $2 and deleted_at is null returning id", [id, m.workspaceId, m.userId]);
  if (!rows.length) throw new UserError("That opportunity does not exist, or it was removed.", 404);
}

/** Starts the priced bid for an opportunity, or gives back the one it already has. */
export async function startBid(m: Member, id: string): Promise<string> {
  const o = await readOpportunity(m, id);
  if (o.bid) return o.bid.id;
  const [rates, partners] = await Promise.all([listRates(m), listPartners(m)]);
  const bid = await createBid(m, bidFrom(o.doc, partners, rates[0]?.data.rates));
  const won = await transaction(async (c) => {
    // Wait for anyone else starting this bid first. Without the lock, two people at the same moment could both win.
    await c.query("select 1 from app.opportunity where id = $1 and workspace_id = $2 for update", [id, m.workspaceId]);
    const r = await c.query(
      `update app.opportunity o set bid_id = $3, rev = rev + 1, updated_by = $4, updated_at = now(), doc = jsonb_set(doc, '{stage}', '"bidding"')
       where id = $1 and workspace_id = $2 and deleted_at is null and not exists (select 1 from app.bid b where b.id = o.bid_id and b.deleted_at is null) returning id`,
      [id, m.workspaceId, bid, m.userId],
    );
    return r.rows.length > 0;
  });
  if (won) return bid;
  // Two people pressed the button at once. Keep the first bid and drop this one.
  await deleteBid(m, bid);
  return (await readOpportunity(m, id)).bid!.id;
}
/** The opportunity a bid came from. */
export async function opportunityOf(m: Member, bidId: string): Promise<SavedOpportunity | null> {
  checkId(bidId, "bid");
  const [r] = await query<OpportunityDb>(`select ${FIELDS}, o.doc ${FROM} where o.bid_id = $1 and o.workspace_id = $2 and o.deleted_at is null limit 1`, [bidId, m.workspaceId]);
  return r ? toSaved(r) : null;
}

export async function listPartners(m: Member): Promise<Array<Saved<Partner>>> {
  const rows = await query<{ id: string; rev: number; doc: unknown; updated_at: Date | string }>("select id, rev, doc, updated_at from app.partner where workspace_id = $1 and deleted_at is null order by lower(doc->>'company') limit 1000", [m.workspaceId]);
  return rows.map((r) => ({ id: r.id, rev: r.rev, doc: Partner.parse(r.doc), updatedAt: when(r.updated_at) }));
}
export async function addPartner(m: Member, doc: Partner): Promise<string> {
  const [r] = await query<{ id: string }>("insert into app.partner (workspace_id, doc, updated_by) values ($1, $2, $3) returning id", [m.workspaceId, JSON.stringify(doc), m.userId]);
  return r.id;
}
export async function savePartner(m: Member, id: string, rev: number, doc: Partner): Promise<number> {
  checkId(id, "partner");
  const [r] = await query<{ rev: number }>("update app.partner set doc = $4, rev = rev + 1, updated_by = $5, updated_at = now() where id = $1 and workspace_id = $2 and rev = $3 and deleted_at is null returning rev", [id, m.workspaceId, rev, JSON.stringify(doc), m.userId]);
  if (!r) throw stale("partner");
  return r.rev;
}
export async function removePartner(m: Member, id: string): Promise<void> {
  checkId(id, "partner");
  await query("update app.partner set deleted_at = now(), updated_by = $3 where id = $1 and workspace_id = $2 and deleted_at is null", [id, m.workspaceId, m.userId]);
}

/** Everything the search and pipeline pages start with. */
export async function captureData(m: Member) {
  const [profile, opportunities, partners] = await Promise.all([readProfile(m), listOpportunities(m), listPartners(m)]);
  return { profile, opportunities, partners };
}
