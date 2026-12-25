import { notices } from "@/lib/server/notices";
import { openRoute, zipped } from "@/lib/server/open-route";

// The first request after SAM.gov replaces its file reads all of it, which takes several seconds.
export const maxDuration = 120;

/** Every open federal notice, compressed. Searching happens in the browser, so what someone looks for is never sent here. */
export const GET = openRoute(20, async () => zipped((await notices()).list, 3_600));
