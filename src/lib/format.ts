export const usd = (n: number, digits = 0) => `${n < -0.004 ? "−" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
export const signedUsd = (n: number, digits = 0) => `${n < 0 ? "−" : "+"}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
export const pct = (n: number, digits = 1) => `${(n * 100).toLocaleString("en-US", { maximumFractionDigits: digits })}%`;
export const num = (n: number, digits = 0) => n.toLocaleString("en-US", { maximumFractionDigits: digits });
export const count = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
export const shortDate = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", ...(iso.length === 10 ? { timeZone: "UTC" } : {}) });
/** acquisition.gov page for a rule such as "FAR 52.222-41". Null for rules that live elsewhere. */
export function ruleUrl(rule: string): string | null {
  const m = /^FAR (\d+\.\d+(?:-\d+)?)/.exec(rule);
  return m ? `https://www.acquisition.gov/far/${m[1]}` : null;
}
