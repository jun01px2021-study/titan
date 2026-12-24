// The balance check (GET /api/admin/ledger/:id/check, /api/admin/ledger-check):
// what a player has against what their ledger (./ledger) adds up to.
import type { LedgerCurrency } from "./ledger";

/** One currency of a player: the balance against what the ledger adds up to. */
export interface LedgerCheckLine {
	/** The balance on the profile (XP: the score). */
	balance: number;
	currency: LedgerCurrency;
	/** The balance after the newest row; null without rows. */
	last: number | null;
	/** The opening row plus every row since. */
	ledger: number;
	ok: boolean;
	/** Balance before the first row ("Before history started"). */
	opening: number;
	rows: number;
}

/** GET /api/admin/ledger/:id/check: one player, every currency. */
export interface LedgerCheck {
	checkedAt: string;
	lines: LedgerCheckLine[];
	ok: boolean;
}

/** One player whose balance does not match the ledger. */
export interface LedgerCheckFlag {
	balance: number;
	currency: LedgerCurrency;
	last: number | null;
	ledger: number;
	name: string;
	userId: string;
}

/** GET /api/admin/ledger-check: the latest check of every player. */
export interface LedgerCheckRun {
	/** Player and currency pairs with ledger rows that were compared. */
	checked: number;
	/** Up to 200 mismatches, the rest only counted in `flaggedCount`. */
	flagged: LedgerCheckFlag[];
	flaggedCount: number;
	/** null: never run yet. */
	ranAt: string | null;
}
