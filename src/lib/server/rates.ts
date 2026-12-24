import "server-only";
import { RateSet, type SavedRateSet } from "../rates/types";
import { query } from "./db";
import { UserError, type Member } from "./session";

interface Row {
  id: string;
  name: string;
  rev: number;
  data: unknown;
  updated_at: Date | string;
}
/** The saved id and name always win over whatever was in the document. */
const open = (r: Row): SavedRateSet => {
  const data = RateSet.parse(r.data);
  return { id: r.id, name: r.name, rev: r.rev, updatedAt: new Date(r.updated_at).toISOString(), data: { ...data, rates: { ...data.rates, setId: r.id, name: r.name } } };
};
const gone = () => new UserError("Those rates do not exist, or they were deleted.", 404);
const checkId = (id: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw gone();
};

export async function listRates(m: Member): Promise<SavedRateSet[]> {
  return (await query<Row>("select id, name, rev, data, updated_at from app.rate_set where workspace_id = $1 order by updated_at desc limit 100", [m.workspaceId])).map(open);
}
export async function readRates(m: Member, id: string): Promise<SavedRateSet> {
  checkId(id);
  const [r] = await query<Row>("select id, name, rev, data, updated_at from app.rate_set where id = $1 and workspace_id = $2", [id, m.workspaceId]);
  if (!r) throw gone();
  return open(r);
}
export async function createRates(m: Member, name: string, data: RateSet): Promise<string> {
  const [r] = await query<{ id: string }>("insert into app.rate_set (workspace_id, name, data, updated_by) values ($1, $2, $3, $4) returning id", [m.workspaceId, name, JSON.stringify(data), m.userId]);
  return r.id;
}
export async function saveRates(m: Member, id: string, rev: number, name: string, data: RateSet): Promise<number> {
  checkId(id);
  const [r] = await query<{ rev: number }>("update app.rate_set set name = $4, data = $5, rev = rev + 1, updated_by = $6, updated_at = now() where id = $1 and workspace_id = $2 and rev = $3 returning rev", [id, m.workspaceId, rev, name, JSON.stringify(data), m.userId]);
  if (r) return r.rev;
  await readRates(m, id);
  throw new UserError("Someone else changed these rates while you had them open. Reload to see their version.", 409);
}
export async function deleteRates(m: Member, id: string): Promise<void> {
  checkId(id);
  const rows = await query("delete from app.rate_set where id = $1 and workspace_id = $2 returning id", [id, m.workspaceId]);
  if (!rows.length) throw gone();
}
