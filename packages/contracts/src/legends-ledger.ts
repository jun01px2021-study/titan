// The Legends contribution ledger (#870): a permanent statement of who did
// what to a legend, when, where and with what. `legends_damage` keeps one
// running total per player and boss, and `legends_deltas` rows are deleted
// once they are folded into the pool, so neither can say where or how.
//
// The fold (apps/server/src/services/legends/fold.ts) writes the ledger in
// the same transaction that deletes the folded deltas, one row per bucket:
// boss, player, kind, Law code, UTC minute and where it happened (server,
// map, mode, class, weapon, team; null when the game did not say). The read
// API is legends-stats.ts.

/**
 * What a ledger amount is:
 * - `damage`: hits on the legend's robot (`boss_damage`) and play that is not
 *   one of the kinds below (captures, tanks, healing, a finished contract);
 * - `heal`: the legend healed (a lost wave, a missed order), a negative amount
 *   with no player;
 * - `kill`, `assist`, `uber`: play of those Law codes on any server;
 * - `legendKill`: the legend's robot killed (its health left and the chunk);
 * - `order`: a filled order of the day (2% of the bar, no player);
 * - `healPrevented`: a heal the community stopped before it landed (#1002: a
 *   filled order's missed-order heal, a second wind stopped by its order, a
 *   counterattack held off by a busy day, a killed healer escort), a positive
 *   amount with no player. It never moves the bar, so it is never damage.
 */
export const LEGEND_LEDGER_KINDS = [
	"damage",
	"heal",
	"kill",
	"assist",
	"uber",
	"legendKill",
	"order",
	"healPrevented",
] as const;
export type LegendLedgerKind = (typeof LEGEND_LEDGER_KINDS)[number];

/** Law codes that are kills (the weak point kills count as kills too). */
const KILL_CODES: ReadonlySet<string> = new Set([
	"kill",
	"kill_airborne",
	"kill_crit",
]);
const UBER_RE = /uber/u;

/** The kind of a `legend:do:<code>` play code. */
export function legendLedgerKindOf(code: string): LegendLedgerKind {
	if (KILL_CODES.has(code)) {
		return "kill";
	}
	if (code === "assist") {
		return "assist";
	}
	return UBER_RE.test(code) ? "uber" : "damage";
}

/** A ledger kind from stored text (rows before #870 carry none). */
export function legendLedgerKind(
	kind: string | null | undefined,
	delta: number,
	hasPlayer: boolean
): LegendLedgerKind {
	const known = LEGEND_LEDGER_KINDS.find((k) => k === kind);
	if (known) {
		return known;
	}
	if (delta < 0) {
		return "heal";
	}
	return hasPlayer ? "damage" : "order";
}

const MODE_RE = /^([a-z]{2,8})_/u;

/** Game mode from a map name's prefix (`mvm_coaltown` -> `mvm`), or null. */
export function legendModeOfMap(map: string | null | undefined): string | null {
	const m = MODE_RE.exec((map ?? "").toLowerCase());
	return m?.[1] ?? null;
}

/** Start of the UTC minute of `at` (a ledger bucket). */
export function legendLedgerMinute(at: Date): Date {
	return new Date(Math.floor(at.getTime() / 60_000) * 60_000);
}

/** Where a contribution happened; every field is null when not known. */
export interface LegendLedgerSource {
	className: string | null;
	map: string | null;
	mode: string | null;
	serverId: string | null;
	team: string | null;
	weapon: string | null;
}

export const LEGEND_EMPTY_SOURCE: LegendLedgerSource = {
	className: null,
	map: null,
	mode: null,
	serverId: null,
	team: null,
	weapon: null,
};
