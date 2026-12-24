// Looks that stay an unlock row for good. Such a row is never turned into a
// copy in the inventory (../inventory/site-unlocks.ts), because a copy could
// be sold or traded like a bought one. It counts as owned (./ownership.ts), so
// its player wears it. Two kinds: a look that hours gave (./playtime-looks.ts)
// and a look claimed for Mileage (#326, ../mileage/claim.ts).
import { FREE_LOOK_ROWS, isFreeLookRow } from "./playtime-looks";

/** `FlairUnlock.source` of a look claimed for Mileage. */
export const MILEAGE_LOOK_SOURCE = "mileage";

/** Matches the rows that stay rows. For `$nor`. */
export const KEPT_LOOK_ROWS = [FREE_LOOK_ROWS, { source: MILEAGE_LOOK_SOURCE }];

/** The same rule for a row that was read. */
export const isKeptLookRow = (row: {
	itemId: string;
	priceCents?: number | null;
	source?: string | null;
}): boolean => row.source === MILEAGE_LOOK_SOURCE || isFreeLookRow(row);
