import { z } from "zod";
import { AiUnavailableError, aiReady, askJson } from "@/lib/ai/ask";
import { AiReading, checkReading, READER_INSTRUCTIONS } from "@/lib/reader/ai";
import { selectPages } from "@/lib/reader/select";
import { paidCall } from "@/lib/server/limit";
import { memberRoute, readBody, UserError } from "@/lib/server/session";

export const maxDuration = 300;

const Body = z.object({ pages: z.array(z.object({ doc: z.string().max(300), page: z.string().max(40), text: z.string().max(400_000) })).min(1).max(3000) });

export const POST = memberRoute(async (request, member) => {
  if (!aiReady()) throw new UserError("AI reading is not switched on for this site.", 503);
  const { pages } = await readBody(request, Body, 4_400_000);
  await paidCall("ai", member.workspaceId);
  const selection = selectPages(pages);
  try {
    const reading = await askJson({ schema: AiReading, system: READER_INSTRUCTIONS, prompt: selection.text });
    return Response.json({ reading: checkReading(reading, pages), skipped: selection.skipped.length });
  } catch (e) {
    if (e instanceof AiUnavailableError) throw new UserError(e.message, 503);
    throw e;
  }
});
