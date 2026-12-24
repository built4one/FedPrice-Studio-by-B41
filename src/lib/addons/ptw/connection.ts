import "server-only";
import type { PriceToWinProvider } from "./contract";
import { federalBidIntelligence } from "./federal-bid-intelligence";

export const ptwReady = () => Boolean(process.env.PTW_ADDON_URL);

/** The connected add-on, or null. To connect a different app, return another provider here. */
export function ptwProvider(): PriceToWinProvider | null {
  const url = process.env.PTW_ADDON_URL;
  return url ? federalBidIntelligence({ url, key: process.env.PTW_ADDON_KEY, webUrl: process.env.PTW_ADDON_WEB_URL }) : null;
}
