export const STATUSES = ["draft", "approved", "submitted", "won", "lost"] as const;
export type Status = (typeof STATUSES)[number];
export const STATUS_NAMES: Record<Status, string> = { draft: "Draft", approved: "Approved", submitted: "Submitted", won: "Won", lost: "Lost" };

/** Where a bid can go next. Only a draft can be edited, so an approved price can't drift. */
export const NEXT: Record<Status, Status[]> = { draft: ["approved"], approved: ["submitted", "draft"], submitted: ["won", "lost", "draft"], won: ["submitted"], lost: ["submitted"] };
