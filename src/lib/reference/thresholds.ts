/**
 * Dollar thresholds and rates that change by law or memo. Everything date-sensitive lives in this one file.
 * CHECKED is the day each value was last compared with its source.
 */
export const CHECKED = "2026-12-24";

export const HEALTH_WELFARE = {
  /** All Agency Memorandum 252, for wage determinations outside Hawaii. */
  standard: 5.92,
  /** For contracts that include the paid sick leave clause (Executive Order 13706, FAR 52.222-62). */
  withSickLeave: 5.42,
  effective: "2026-08-10",
  source: "Department of Labor All Agency Memorandum 252",
};

/** Certified cost or pricing data. DoD, NASA and Coast Guard moved to $10 million for contracts after June 30, 2026. */
export const CERTIFIED_DATA = { civilian: 2_500_000, defense: 10_000_000, source: "FAR 15.403-4 and the FY2026 NDAA" };

/** Cost Accounting Standards, CAS Board final rule effective October 1, 2026. Small businesses are exempt. */
export const CAS = { contract: 35_000_000, full: 100_000_000, source: "CAS Board final rule, effective October 1, 2026" };

/** Statutory limits on fixed fee, as a share of estimated cost. */
export const FEE_LIMIT = { research: 0.15, other: 0.1, source: "FAR 15.404-4(c)(4)(i)" };

/** Most a small-business prime may pay subcontractors that don't share its status, by type of work. */
export const SUBCONTRACT_LIMIT = { services: 0.5, research: 0.5, supplies: 0.5, construction: 0.85, trade: 0.75, source: "FAR 52.219-14" } as const;

/** Share of meals and incidentals paid on the first and last day of a trip (Federal Travel Regulation 301-11.101). */
export const TRAVEL_DAY = 0.75;
