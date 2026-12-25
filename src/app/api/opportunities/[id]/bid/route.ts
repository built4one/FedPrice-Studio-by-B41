import { startBid } from "@/lib/server/capture";
import { memberRoute } from "@/lib/server/session";

/** Starts the price for an opportunity, with its facts and chosen quotes filled in. */
export const POST = memberRoute<{ id: string }>(async (_request, member, { id }) => Response.json({ id: await startBid(member, id) }, { status: 201 }));
