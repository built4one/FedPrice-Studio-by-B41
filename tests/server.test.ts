import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { calculate } from "@/lib/engine/calculate";
import { Opportunity, Partner, Profile, QuoteRow } from "@/lib/capture/types";
import { sampleBid } from "@/lib/sample";
import type { Member } from "@/lib/server/session";

// Runs the real SQL on an in-process Postgres in a throwaway folder. Set TEST_DATABASE_URL to run it on an empty
// Postgres database that already has db/001_init.sql instead.
const folder = mkdtempSync(join(tmpdir(), "fedprice-test-"));
process.env.FEDPRICE_LOCAL_DB = "1";
process.env.FEDPRICE_LOCAL_DB_DIR = folder;
delete process.env.DATABASE_URL;
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

type Server = typeof import("@/lib/server/accounts") & typeof import("@/lib/server/bids") & typeof import("@/lib/server/links") & typeof import("@/lib/server/rates") & typeof import("@/lib/server/team") & typeof import("@/lib/server/limit") & Pick<typeof import("@/lib/server/db"), "query">;
let s: Server;
let c: typeof import("@/lib/server/capture");
const people: Record<string, Member> = {};
const member = async (email: string): Promise<Member> => {
  const [m] = await s.query<{ id: string; name: string; workspace_id: string; workspace: string; role: Member["role"] }>('select u.id, u.name, m.workspace_id, w.name as workspace, m.role from app."user" u join app.member m on m.user_id = u.id join app.workspace w on w.id = m.workspace_id where u.email = $1', [email]);
  return { userId: m.id, name: m.name, email, workspaceId: m.workspace_id, workspace: m.workspace, role: m.role };
};
const password = "long enough password";

beforeAll(async () => {
  const [a, b, l, r, t, k, d] = await Promise.all([import("@/lib/server/accounts"), import("@/lib/server/bids"), import("@/lib/server/links"), import("@/lib/server/rates"), import("@/lib/server/team"), import("@/lib/server/limit"), import("@/lib/server/db")]);
  s = { ...a, ...b, ...l, ...r, ...t, ...k, query: d.query };
  c = await import("@/lib/server/capture");
  await s.signUp({ name: "Owner One", company: "First Co", email: "One@Example.com", password }, "10.0.0.1");
  await s.signUp({ name: "Owner Two", company: "Second Co", email: "two@example.com", password }, "10.0.0.2");
  people.owner = await member("one@example.com");
  people.stranger = await member("two@example.com");
  const link = await s.createLink(people.owner, "join");
  await s.acceptLink(link.split("/").pop()!, { name: "Team Mate", email: "mate@example.com", password });
  people.mate = await member("mate@example.com");
}, 60_000);
afterAll(() => rmSync(folder, { recursive: true, force: true }));

describe("accounts", () => {
  it("puts an invited person in the same workspace as a member", () => {
    expect(people.mate).toMatchObject({ workspaceId: people.owner.workspaceId, role: "member" });
    expect(people.owner.role).toBe("owner");
    expect(people.stranger.workspaceId).not.toBe(people.owner.workspaceId);
  });
  it("refuses a second account for one email, a short password and a used link", async () => {
    await expect(s.signUp({ name: "X", company: "Y", email: "ONE@example.com", password }, "10.0.0.3")).rejects.toThrow(/already has an account/);
    await expect(s.signUp({ name: "X", company: "Y", email: "new@example.com", password: "short" }, "10.0.0.3")).rejects.toThrow(/10 characters/);
    const token = (await s.createLink(people.owner, "join")).split("/").pop()!;
    await s.acceptLink(token, { name: "Third", email: "three@example.com", password });
    await expect(s.acceptLink(token, { name: "Fourth", email: "four@example.com", password })).rejects.toThrow(/already used/);
    expect(await s.readLink(token)).toBeNull();
  });
  it("lets only owners invite, and only reset people in their own workspace", async () => {
    await expect(s.createLink(people.mate, "join")).rejects.toThrow(/owner/);
    await expect(s.createLink(people.owner, "reset", people.stranger.userId)).rejects.toThrow(/not in this workspace/);
  });
});

describe("bids", () => {
  it("keeps companies apart", async () => {
    const id = await s.createBid(people.owner, sampleBid());
    const { rev, doc } = await s.readBid(people.mate, id);
    await s.saveVersion(people.owner, id, "First");
    for (const attempt of [() => s.readBid(people.stranger, id), () => s.saveBid(people.stranger, id, rev, doc), () => s.deleteBid(people.stranger, id), () => s.saveVersion(people.stranger, id, "x"), () => s.readVersion(people.stranger, id, 1), () => s.setStatus(people.stranger, id, "approved", rev)]) await expect(attempt()).rejects.toMatchObject({ status: 404 });
    expect(await s.readHistory(people.stranger, id)).toEqual({ versions: [], activity: [] });
    expect((await s.listBids(people.stranger)).map((b) => b.id)).not.toContain(id);
    expect((await s.listBids(people.mate)).find((b) => b.id === id)!.total).toBe(calculate(doc).total.price);
  });

  it("stops one person from overwriting another", async () => {
    const id = await s.createBid(people.owner, sampleBid());
    const [a, b] = [await s.readBid(people.owner, id), await s.readBid(people.mate, id)];
    a.doc.labor[0].pay = 70;
    expect(await s.saveBid(people.owner, id, a.rev, a.doc)).toBe(a.rev + 1);
    b.doc.labor[0].pay = 10;
    await expect(s.saveBid(people.mate, id, b.rev, b.doc)).rejects.toMatchObject({ status: 409 });
    expect((await s.readBid(people.owner, id)).doc.labor[0].pay).toBe(70);
  });

  it("locks an approved price and keeps the exact copy that was approved", async () => {
    const id = await s.createBid(people.owner, sampleBid());
    const { rev, doc } = await s.readBid(people.owner, id);
    await expect(s.setStatus(people.mate, id, "approved", rev)).rejects.toMatchObject({ status: 403 });
    const approved = await s.setStatus(people.owner, id, "approved", rev);
    await expect(s.saveBid(people.owner, id, approved.rev, doc)).rejects.toMatchObject({ status: 423 });
    await expect(s.deleteBid(people.mate, id)).rejects.toMatchObject({ status: 403 });
    await expect(s.setStatus(people.owner, id, "won", approved.rev)).rejects.toThrow(/can't move/);
    expect(await s.readVersion(people.mate, id, 1)).toEqual(doc);
    const open = await s.setStatus(people.owner, id, "draft", approved.rev);
    expect(await s.saveBid(people.mate, id, open.rev, doc)).toBe(open.rev + 1);
    expect((await s.readHistory(people.owner, id)).activity.map((a) => a.what)).toEqual(["Reopened the bid for changes", "Approved the price as version 1", "Created the bid"]);
  });

  it("numbers versions in order even when saved at the same moment", async () => {
    const id = await s.createBid(people.owner, sampleBid());
    expect((await Promise.all(["a", "b", "c"].map((l) => s.saveVersion(people.owner, id, l)))).sort()).toEqual([1, 2, 3]);
  });
});

describe("rates", () => {
  it("saves, guards against overwriting, and stays inside the company", async () => {
    const data = { method: "typed" as const, accounts: [], rates: sampleBid().rates, notes: "" };
    const id = await s.createRates(people.owner, "2027 rates", data);
    expect((await s.readRates(people.mate, id)).data.rates).toMatchObject({ setId: id, name: "2027 rates" });
    expect(await s.saveRates(people.mate, id, 1, "2027 rates v2", data)).toBe(2);
    await expect(s.saveRates(people.owner, id, 1, "stale", data)).rejects.toMatchObject({ status: 409 });
    await expect(s.readRates(people.stranger, id)).rejects.toMatchObject({ status: 404 });
    await expect(s.deleteRates(people.stranger, id)).rejects.toMatchObject({ status: 404 });
  });
});

describe("people leaving", () => {
  it("lets only another owner in the same company remove someone, and keeps the history", async () => {
    const bid = await s.createBid(people.mate, sampleBid());
    await expect(s.removePerson(people.mate, people.owner.userId)).rejects.toMatchObject({ status: 403 });
    await expect(s.removePerson(people.stranger, people.mate.userId)).rejects.toMatchObject({ status: 404 });
    await expect(s.removePerson(people.owner, people.owner.userId)).rejects.toThrow(/your own access/);
    await s.removePerson(people.owner, people.mate.userId);
    expect((await s.listPeople(people.owner)).map((p) => p.email)).not.toContain("mate@example.com");
    expect(await s.query('select 1 from app.account where "userId" = $1', [people.mate.userId])).toEqual([]);
    expect((await s.readHistory(people.owner, bid)).activity[0].by).toBe("Team Mate");
    // The same person can come back with a new invite.
    await s.acceptLink((await s.createLink(people.owner, "join")).split("/").pop()!, { name: "Team Mate", email: "mate@example.com", password });
    expect(await member("mate@example.com")).toMatchObject({ workspaceId: people.owner.workspaceId, role: "member" });
  });
});

it("limits paid calls by company, and starts over the next day", async () => {
  process.env.PAID_CALLS_PER_DAY = "2";
  await s.paidCall("ai", people.owner.workspaceId);
  await s.paidCall("ai", people.owner.workspaceId);
  await expect(s.paidCall("ai", people.owner.workspaceId)).rejects.toMatchObject({ status: 429 });
  await s.paidCall("ptw", people.owner.workspaceId);
  await s.paidCall("ai", people.stranger.workspaceId);
  await s.query('update app."rateLimit" set "lastRequest" = "lastRequest" - 90000000 where key = $1', [`ai:${people.owner.workspaceId}`]);
  await s.paidCall("ai", people.owner.workspaceId);
});

it("asks for the access code when one is set, but not on an invite", async () => {
  process.env.SIGN_UP_CODE = "Pilot-2027";
  const person = { name: "New Buyer", company: "Buyer Co", email: "buyer@example.com", password };
  await expect(s.signUp(person, "10.0.0.9")).rejects.toMatchObject({ status: 403 });
  await expect(s.signUp({ ...person, code: "guess" }, "10.0.0.9")).rejects.toThrow(/access code/);
  const link = await s.createLink(people.owner, "join");
  await s.acceptLink(link.split("/").pop()!, { name: "Invited", email: "invited@example.com", password });
  expect(await s.signUp({ ...person, code: " pilot-2027 " }, "10.0.0.9")).toBe("buyer@example.com");
  delete process.env.SIGN_UP_CODE;
});

describe("pipeline", () => {
  const doc = (noticeId: string | null, title = "Help desk support") => Opportunity.parse({ source: "sam", facts: { noticeId, title, number: "47QTCA27Q0001", agency: "General Services Administration", kind: "solicitation", setAside: "SDVOSBC", due: "2027-06-01", naics: "541513", description: "Long text" } });

  it("keeps one copy of a notice per company, and only that company sees it", async () => {
    const id = "a".repeat(32);
    const first = await c.addOpportunity(people.owner, doc(id));
    expect(await c.addOpportunity(people.mate, doc(id))).toEqual({ id: first.id, existing: true });
    expect((await c.addOpportunity(people.stranger, doc(id))).existing).toBe(false);
    await expect(c.readOpportunity(people.stranger, first.id)).rejects.toThrow(/does not exist/);
    await expect(c.saveOpportunity(people.stranger, first.id, 1, doc(id))).rejects.toThrow(/does not exist/);
    await expect(c.removeOpportunity(people.stranger, first.id)).rejects.toThrow(/does not exist/);
    await expect(c.startBid(people.stranger, first.id)).rejects.toThrow(/does not exist/);
    const [row] = await c.listOpportunities(people.owner);
    expect(row.doc.facts).toMatchObject({ title: "Help desk support", description: "" });
    expect((await c.readOpportunity(people.mate, first.id)).doc.facts.description).toBe("Long text");
    await c.removeOpportunity(people.owner, first.id);
    expect((await c.addOpportunity(people.owner, doc(id))).existing).toBe(false);
  });
  it("stops two people from overwriting each other, and signs the log itself", async () => {
    const { id } = await c.addOpportunity(people.owner, doc("b".repeat(32)));
    const o = await c.readOpportunity(people.owner, id);
    const next = { ...o.doc, stage: "bidding" as const, decision: { go: true, why: "Good fit", by: "Forged", at: "" }, log: [{ at: "", by: "Forged", what: "Forged" }] };
    const done = await c.saveOpportunity(people.mate, id, o.rev, next);
    expect(done.doc.decision!.by).toBe("Team Mate");
    expect(done.doc.log.map((l) => [l.by, l.what])).toEqual([["Team Mate", "Decided to bid: Good fit"], ["Owner One", "Saved this opportunity"]]);
    await expect(c.saveOpportunity(people.owner, id, o.rev, next)).rejects.toThrow(/Someone else changed/);
  });
  it("starts one bid with chosen quotes, and follows the bid's status", async () => {
    const partner = await c.addPartner(people.owner, Partner.parse({ company: "Acme", small: "yes", statuses: ["sdvosb"] }));
    const { id } = await c.addOpportunity(people.owner, { ...doc("c".repeat(32)), quotes: [QuoteRow.parse({ id: "q1", partnerId: partner, company: "Acme", kind: "subcontract", what: "Tier 3 support", unitPrice: 90_000, every: "year", status: "chosen" })] });
    const bids = await Promise.all([c.startBid(people.owner, id), c.startBid(people.mate, id)]);
    expect(bids[0]).toBe(bids[1]);
    const bid = await s.readBid(people.owner, bids[0]);
    expect(bid.doc.basics).toMatchObject({ setAside: "sdvosb", solicitation: "47QTCA27Q0001", dueDate: "2027-06-01" });
    expect(bid.doc.costs[0]).toMatchObject({ company: "Acme", similarlySituated: true, quoteId: "q1" });
    expect((await s.listBids(people.owner)).filter((b) => b.title === "Help desk support")).toHaveLength(1);
    expect((await c.opportunityOf(people.owner, bids[0]))!.id).toBe(id);
    expect(await c.opportunityOf(people.stranger, bids[0])).toBeNull();
    const o = await c.readOpportunity(people.owner, id);
    expect(o).toMatchObject({ doc: { stage: "bidding" }, bid: { id: bids[0], status: "draft" } });
    await s.deleteBid(people.owner, bids[0]);
    expect((await c.readOpportunity(people.owner, id)).bid).toBeNull();
    expect(await c.startBid(people.owner, id)).not.toBe(bids[0]);
  });
  it("saves the company profile and partners for the whole company", async () => {
    expect(await c.readProfile(people.owner)).toMatchObject({ rev: 0, doc: { small: "unsure" } });
    const mine = Profile.parse({ small: "yes", naics: ["541513"] });
    expect(await c.saveProfile(people.owner, 0, mine)).toBe(1);
    expect((await c.readProfile(people.mate)).doc.naics).toEqual(["541513"]);
    expect((await c.readProfile(people.stranger)).doc.naics).toEqual([]);
    await expect(c.saveProfile(people.mate, 0, mine)).rejects.toThrow(/Someone else changed/);
    expect(await c.saveProfile(people.mate, 1, mine)).toBe(2);
    const id = await c.addPartner(people.stranger, Partner.parse({ company: "Beta" }));
    await expect(c.savePartner(people.owner, id, 1, Partner.parse({ company: "Taken" }))).rejects.toThrow();
    await c.removePartner(people.owner, id);
    expect((await c.listPartners(people.stranger)).map((p) => p.doc.company)).toEqual(["Beta"]);
  });
});
