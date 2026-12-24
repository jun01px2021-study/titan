// Budget alerts (ARCHITECTURE.md §9.2): one open `budgetExceeded` or
// `budgetWarning` alert per server, field and UTC hour. A value-flow breach
// also pages the admins in plain words (budget-text.ts, #1134): the server
// by name, what went over with the numbers, what happened to the event, and
// a link to that server's admin page. The token stays live (#825).
import { GameAlertModel } from "@hype/db";
import {
	BUDGET_DAILY_HOURS,
	BUDGET_UNUSUAL,
	BUDGET_WARN_FRACTION,
} from "@hype/game-contract";

import {
	type BudgetFate,
	type BudgetWindow,
	budgetExceededText,
	budgetUnusualText,
	budgetWarningText,
} from "./budget-text";
import {
	type BudgetExceeded,
	type BudgetUsage,
	dailyLimit,
	hourOf,
	isValueFlow,
	notifyAdmins,
} from "./budgets";
import type { BudgetField, GameServerCtx, ObjectId } from "./types";

const openingAlerts = new Map<string, Promise<void>>();

/**
 * Open the (server, kind, field, hour) budget alert once. The upsert has no
 * unique index behind it, so concurrent player groups of one batch would
 * each insert a row: calls for the same key in this process share one
 * in-flight upsert.
 */
function openHourlyAlert(
	serverId: ObjectId,
	kind: "budgetExceeded" | "budgetWarning",
	field: BudgetField,
	now: Date,
	message: string,
	onOpened?: () => Promise<void>
): Promise<void> {
	const hour = hourOf(now);
	const key = `${String(serverId)}|${kind}|${field}|${hour}`;
	const inFlight = openingAlerts.get(key);
	if (inFlight) {
		return inFlight;
	}
	const run = GameAlertModel.updateOne(
		{
			"data.field": field,
			"data.hour": hour,
			kind,
			resolvedAt: null,
			serverId,
		},
		{ $setOnInsert: { message } },
		{ upsert: true }
	)
		.then(async (res) => {
			// Only the call that opened the alert runs the follow-up.
			if (res.upsertedCount > 0 && onOpened) {
				await onOpened();
			}
		})
		.catch(() => undefined)
		.finally(() => {
			openingAlerts.delete(key);
		});
	openingAlerts.set(key, run);
	return run;
}

/**
 * A budget breach: one open `budgetExceeded` alert per server, field and
 * hour. A value flow also pages the admins once for that hour; the token
 * stays live, so they decide whether to suspend it. `fate`: what became of
 * the event that went over (held for replay, or refused on the spot).
 */
export async function alertBudgetExceeded(
	server: GameServerCtx,
	error: BudgetExceeded,
	now: Date,
	fate: BudgetFate
): Promise<void> {
	const { field } = error;
	const text = budgetExceededText(server, field, error.breach, fate);
	await openHourlyAlert(
		server._id,
		"budgetExceeded",
		field,
		now,
		text.message,
		isValueFlow(field)
			? () =>
					notifyAdmins({
						message: text.message,
						payload: {
							field,
							href: text.href,
							serverId: String(server._id),
						},
						title: text.title,
						type: "game.server.budgetExceeded",
					})
			: undefined
	);
}

/** The window that went over a level, with the numbers for the alert. */
interface Crossing {
	limit: number;
	used: number;
	window: BudgetWindow;
}

/** Did `v` more take a window from below `level` to `level` or above? */
const crossed = (after: number, v: number, level: number) =>
	after >= level && after - v < level;

/** The window that `v` took over `share` of its limit: the hour, else the day. */
function crossing(
	v: number,
	after: { day: number; hour: number },
	limit: { day: number; hour: number },
	share: number
): Crossing | null {
	for (const window of ["hour", "day"] as const) {
		if (crossed(after[window], v, limit[window] * share)) {
			return { limit: limit[window], used: after[window], window };
		}
	}
	return null;
}

/**
 * The flow took a field over its unusual level (`BUDGET_UNUSUAL`): one alert
 * per server, field and hour, and the admins are paged, because the limit
 * itself is too far away to notice a leaked server key in time (#1902).
 */
async function warnUnusual(
	server: GameServerCtx,
	field: BudgetField,
	over: Crossing,
	now: Date
): Promise<void> {
	const text = budgetUnusualText(
		server,
		field,
		over.window,
		over.used,
		over.limit
	);
	await openHourlyAlert(
		server._id,
		"budgetWarning",
		field,
		now,
		text.message,
		() =>
			notifyAdmins({
				message: text.message,
				payload: { field, href: text.href, serverId: String(server._id) },
				title: text.title,
				type: "game.server.budgetWarning",
			})
	);
}

/** `warnBudget` for one field that `v` was added to. */
async function warnField(
	server: GameServerCtx,
	field: BudgetField,
	v: number,
	usage: BudgetUsage,
	now: Date
): Promise<void> {
	const hourly = server.budgets[field];
	if (hourly <= 0) {
		return;
	}
	const after = {
		day: (usage.daily?.[field] ?? 0) + v,
		hour: (usage[field] ?? 0) + v,
	};
	const usual = BUDGET_UNUSUAL[field];
	if (usual !== undefined && usual < hourly * BUDGET_WARN_FRACTION) {
		const level = { day: usual * BUDGET_DAILY_HOURS, hour: usual };
		const over = crossing(v, after, level, 1);
		if (over) {
			await warnUnusual(server, field, over, now);
		}
		return;
	}
	const limit = { day: dailyLimit(server, field), hour: hourly };
	const over = crossing(v, after, limit, BUDGET_WARN_FRACTION);
	if (!over) {
		return;
	}
	await openHourlyAlert(
		server._id,
		"budgetWarning",
		field,
		now,
		budgetWarningText(
			server,
			field,
			over.window,
			over.used,
			over.limit,
			Math.round(BUDGET_WARN_FRACTION * 100)
		)
	);
}

/**
 * After commit: alert admins (once per server, field and hour) when this
 * flow pushed a field past `BUDGET_WARN_FRACTION` of its hourly or daily
 * limit, or past its unusual level when that is lower.
 */
export async function warnBudget(
	server: GameServerCtx,
	usage: BudgetUsage,
	flow: Partial<Record<BudgetField, number>>,
	now: Date
): Promise<void> {
	for (const [k, v] of Object.entries(flow)) {
		if (typeof v === "number" && v > 0) {
			// biome-ignore lint/performance/noAwaitInLoops: rare, one alert per crossed field
			await warnField(server, k as BudgetField, v, usage, now);
		}
	}
}
