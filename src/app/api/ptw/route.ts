import { ptwProvider } from "@/lib/addons/ptw/connection";
import { checkQuestionFiles, TargetQuestion } from "@/lib/addons/ptw/contract";
import { AddOnError } from "@/lib/addons/ptw/federal-bid-intelligence";
import { paidCall } from "@/lib/server/limit";
import { memberRoute, UserError } from "@/lib/server/session";

export const maxDuration = 300;

export const POST = memberRoute(async (request, member) => {
  const provider = ptwProvider();
  if (!provider) throw new UserError("The Price to Win add-on is not connected to this site.", 503);
  const form = await request.formData().catch(() => null);
  const files = (form?.getAll("files") ?? []).filter((f): f is File => f instanceof File);
  const problem = checkQuestionFiles(files);
  if (problem) throw new UserError(problem);
  let raw: unknown = null;
  try {
    raw = JSON.parse(String(form?.get("question") ?? ""));
  } catch {
    // Reported as an invalid request below.
  }
  const question = TargetQuestion.safeParse(raw);
  if (!question.success) throw new UserError("That request is not valid.");
  await paidCall("ptw", member.workspaceId);
  try {
    return Response.json(await provider.ask(question.data, await Promise.all(files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })))));
  } catch (e) {
    if (e instanceof AddOnError) throw new UserError(e.message, 502);
    throw e;
  }
});
