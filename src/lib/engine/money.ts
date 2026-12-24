/** Rounds half up the way Excel's ROUND does, so the app and the workbook agree to the cent. */
export function round(n: number, digits = 2): number {
  if (!Number.isFinite(n)) return 0;
  const sign = n < 0 ? -1 : 1;
  const shifted = Number(`${Number(Math.abs(n).toPrecision(15))}e${digits}`);
  return sign * Number(`${Math.round(Number(shifted.toPrecision(15)))}e-${digits}`);
}
export const cents = (n: number) => round(n, 2);
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
