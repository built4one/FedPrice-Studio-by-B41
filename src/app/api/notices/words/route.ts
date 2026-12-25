import { notices } from "@/lib/server/notices";
import { openRoute, zipped } from "@/lib/server/open-route";

export const maxDuration = 120;

/** Words from each notice's full text, in the same order as the list. Loaded second, so the list shows sooner. */
export const GET = openRoute(20, async () => zipped((await notices()).words, 3_600));
