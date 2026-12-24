// Staff-facing words for budget alerts (#1134): the server by name, the
// field in plain words, amounts as the site shows them, and what happened to
// the event over the cap. Pure, so the wording is unit-tested.
import { fullCents, fullNumber } from "@hype/contracts/number-format";
import { BUDGET_FIELD_TEXT } from "@hype/game-contract";

import type { BudgetField, GameServerCtx } from "./types";

/** How long a held event waits for room before it is given up (budget-hold.ts). */
export const BUDGET_HOLD_HOURS = 24;

/** Where a breach was: the hourly cap, or the rolling 24 h cap (8 hours' worth). */
export type BudgetWindow = "hour" | "day";

/** The numbers behind one breach, all in the field's own unit. */
export interface BudgetBreach {
	/** This event's own flow of the field. */
	eventAmount: number;
	/** The cap of `window`. */
	limit: number;
	/** Already used in `window` before this event. */
	used: number;
	window: BudgetWindow;
}

/**
 * What became of the event over the cap: `held` (stored and applied later,
 * budget-hold.ts), `refused` (a player waited on it and was told it did not
 * go through) or `account` (a new player account, `newUsers`).
 */
export type BudgetFate = "held" | "refused" | "account";

type ServerNaming = Pick<GameServerCtx, "_id" | "address" | "name">;

/** The field in plain words ("player-to-player transfers (...)"). */
export const budgetFieldLabel = (field: BudgetField): string =>
	BUDGET_FIELD_TEXT[field]?.label ?? field;

/** An amount of `field`: "$4,740.25" for credits, "1,200" for counts. */
export const formatBudgetAmount = (
	field: BudgetField,
	amount: number
): string =>
	BUDGET_FIELD_TEXT[field]?.money ? fullCents(amount) : fullNumber(amount);

/**
 * "titan.tf HK | x1000": the server's name, else its address, else its id.
 * No region: the stored region is not reliable (every server says SEA) and
 * the names already carry the location.
 */
export const serverLabel = (server: ServerNaming): string =>
	server.name || server.address || `Server ${String(server._id)}`;

/** The staff page of one server's game API sync and event audit (same site). */
export const serverAdminHref = (serverId: unknown): string =>
	`/admin/servers/game-api?server=${encodeURIComponent(String(serverId))}`;

const capWords = (window: BudgetWindow) =>
	window === "hour" ? "limit" : "rolling 24-hour limit";

const usedWords = (window: BudgetWindow) =>
	window === "hour" ? "this hour" : "in the last 24 hours";

const FATE_TEXT: Record<BudgetFate, (oversize: boolean) => string> = {
	account: () =>
		"New players are turned away until there is room again; nothing else is stopped.",
	held: (oversize) =>
		oversize
			? `That event is held, not lost: it is applied if the limit is raised within ${BUDGET_HOLD_HOURS} hours, otherwise it is given up and nothing moves.`
			: `That event is held, not lost, and applied automatically once the limit has room (given up after ${BUDGET_HOLD_HOURS} hours).`,
	refused: () =>
		"That event was refused on the spot: the player was told it did not go through and nothing moved, so they can try again.",
};

/** The text of a breach: notification title and message, and the admin link. */
export function budgetExceededText(
	server: ServerNaming,
	field: BudgetField,
	breach: BudgetBreach | null,
	fate: BudgetFate
): { href: string; message: string; title: string } {
	const who = serverLabel(server);
	const what = budgetFieldLabel(field);
	const fmt = (n: number) => formatBudgetAmount(field, n);
	const oversize = breach !== null && breach.eventAmount > breach.limit;
	let numbers: string;
	if (breach && oversize) {
		numbers = `one event of ${fmt(breach.eventAmount)}, more than the whole ${capWords(breach.window)} of ${fmt(breach.limit)}.`;
	} else if (breach) {
		numbers = `${fmt(breach.used)} ${usedWords(breach.window)}, ${capWords(breach.window)} ${fmt(breach.limit)}; an event of ${fmt(breach.eventAmount)} would have taken it to ${fmt(breach.used + breach.eventAmount)}.`;
	} else {
		numbers = "the limit is reached.";
	}
	return {
		href: serverAdminHref(server._id),
		message: `${who}, ${what}: ${numbers} ${FATE_TEXT[fate](oversize)} The server keeps running.`,
		title: `Game server over budget: ${who}`,
	};
}

/** The admin alert when a field crosses the warning fraction of its cap. */
export function budgetWarningText(
	server: ServerNaming,
	field: BudgetField,
	window: BudgetWindow,
	used: number,
	limit: number,
	percent: number
): string {
	const fmt = (n: number) => formatBudgetAmount(field, n);
	return `${serverLabel(server)}, ${budgetFieldLabel(field)}: over ${percent}% of the ${capWords(window)}, ${fmt(used)} ${usedWords(window)} of ${fmt(limit)}.`;
}

/**
 * Spending that is unusual but far from the limit (`BUDGET_UNUSUAL`, #1902):
 * notification title and message, and the admin link.
 */
export function budgetUnusualText(
	server: ServerNaming,
	field: BudgetField,
	window: BudgetWindow,
	used: number,
	usual: number
): { href: string; message: string; title: string } {
	const who = serverLabel(server);
	const fmt = (n: number) => formatBudgetAmount(field, n);
	return {
		href: serverAdminHref(server._id),
		message: `${who}, ${budgetFieldLabel(field)}: ${fmt(used)} ${usedWords(window)}, more than a normal busy ${window} (${fmt(usual)}). Nothing was stopped. If players did not do this themselves, suspend the server's token on its page.`,
		title: `Unusual spending on ${who}`,
	};
}

/** The stored message of a held event (what a resend is answered with). */
export const heldMessage = (field: BudgetField): string =>
	`Held: the server's limit for ${budgetFieldLabel(field)} is full. Applied automatically when there is room (given up after ${BUDGET_HOLD_HOURS} hours).`;
