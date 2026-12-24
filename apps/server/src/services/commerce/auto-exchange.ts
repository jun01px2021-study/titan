// Automatic exchange of gems for credits (titantf/titan#243): the player's
// own rule and its history. Off until the player turns it on, at the rate
// they were shown. ./auto-exchange-run does the exchanges.
//
// Credits are the only target. A withdrawal of TF2 items needs the player: to
// pick the items, agree to the total and accept the Steam trade.
import {
	AUTO_EXCHANGE_GAP_MS,
	AUTO_EXCHANGE_HISTORY,
	type AutoExchangeRequest,
	type AutoExchangeRule,
	type AutoExchangeView,
	nextScheduledExchange,
} from "@hype/contracts/auto-exchange";
import {
	AutoExchangeModel,
	type AutoExchangeRow,
	AutoExchangeRunModel,
	type AutoExchangeRunRow,
} from "@hype/db";

import { assertNotBanned } from "../core/bans";
import { SELL_GEM_CREDIT_CENTS } from "./constants";
import { CommerceError } from "./errors";
import type { ObjectId } from "./types";
import { getProfileByUserId } from "./users";

type Id = string | ObjectId;

export type AutoExchangeLean = AutoExchangeRow & { _id: ObjectId };
type RunLean = AutoExchangeRunRow & { _id: ObjectId };

export function ruleOf(
	row: Pick<AutoExchangeLean, "hour" | "kind" | "threshold" | "weekday">
): AutoExchangeRule {
	switch (row.kind) {
		case "daily":
			return { hour: row.hour, kind: "daily" };
		case "weekly":
			return { hour: row.hour, kind: "weekly", weekday: row.weekday };
		default:
			return { kind: "threshold", threshold: row.threshold };
	}
}

/**
 * When a rule is due next. A "when I have" rule is due an hour after its last
 * run, or at once when it has not run; the job then waits for the gems.
 */
export function dueAfter(
	rule: AutoExchangeRule,
	now: Date,
	lastRunAt?: Date | null
): Date {
	if (rule.kind !== "threshold") {
		return nextScheduledExchange(rule, now);
	}
	const free = lastRunAt ? lastRunAt.getTime() + AUTO_EXCHANGE_GAP_MS : 0;
	return new Date(Math.max(now.getTime(), free));
}

function settingView(row: AutoExchangeLean): AutoExchangeView["setting"] {
	const scheduled = row.status === "on" && row.kind !== "threshold";
	return {
		keep: row.keep,
		nextRunAt: scheduled ? (row.nextRunAt?.toISOString() ?? null) : null,
		pausedReason: row.status === "paused" ? (row.pausedReason ?? null) : null,
		rule: ruleOf(row),
		status: row.status,
	};
}

const runView = (row: RunLean): AutoExchangeView["history"][number] => ({
	at: row.at.toISOString(),
	creditsCents: row.creditsCents,
	gems: row.gems,
	id: String(row._id),
	message: row.message ?? null,
	state: row.state,
});

export async function autoExchangeOf(userId: Id): Promise<AutoExchangeView> {
	const [row, runs] = await Promise.all([
		AutoExchangeModel.findOne({ userId }).lean<AutoExchangeLean>(),
		AutoExchangeRunModel.find({ userId })
			.sort({ dueAt: -1 })
			.limit(AUTO_EXCHANGE_HISTORY)
			.lean<RunLean[]>(),
	]);
	return {
		history: runs.map(runView),
		rateCents: SELL_GEM_CREDIT_CENTS,
		setting: row ? settingView(row) : null,
	};
}

/** Turn it on with this rule (or change it), or turn it off. */
export async function saveAutoExchange(
	userId: Id,
	body: AutoExchangeRequest,
	now = new Date()
): Promise<AutoExchangeView> {
	if (!body.on) {
		await AutoExchangeModel.updateOne(
			{ userId },
			{
				$set: {
					nextRunAt: null,
					pausedReason: null,
					refusals: 0,
					status: "off",
				},
			}
		);
		return await autoExchangeOf(userId);
	}
	if (body.rateCents !== SELL_GEM_CREDIT_CENTS) {
		throw new CommerceError(
			409,
			"PRICE_CHANGED",
			"The rate changed. Look at the new one and turn it on again.",
			{ details: { rateCents: SELL_GEM_CREDIT_CENTS } }
		);
	}
	const profile = await getProfileByUserId(userId);
	await assertNotBanned({ steamId: profile.steamId, userId }, [], now);
	const before = await AutoExchangeModel.findOne(
		{ userId },
		{ lastRunAt: 1 }
	).lean<Pick<AutoExchangeLean, "lastRunAt">>();
	await AutoExchangeModel.updateOne(
		{ userId },
		{
			$set: {
				...body.rule,
				keep: body.keep,
				nextRunAt: dueAfter(body.rule, now, before?.lastRunAt),
				pausedReason: null,
				rateCents: body.rateCents,
				refusals: 0,
				status: "on",
			},
		},
		{ runValidators: true, upsert: true }
	);
	return await autoExchangeOf(userId);
}
