/** Where a visitor's pipeline is kept. In its own file so the sign-in page doesn't load the whole pipeline to ask. */
export const CAPTURE_KEY = "fedprice-capture";
export function hasSavedWork(): boolean {
  try {
    const d = JSON.parse(localStorage.getItem(CAPTURE_KEY) ?? "null") as { opportunities?: unknown[] } | null;
    return (d?.opportunities?.length ?? 0) > 0;
  } catch {
    return false;
  }
}
