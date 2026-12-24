// Runs the automatic exchanges that are due (titantf/titan#243).
//
// Each player's due time is one transaction: the rule moves on to its next
// time, the gems become credits through `sellGems` (what the Convert button
// calls) and the history row and notification are written, or none of it. A
// run that dies half way changed nothing and is done again on the next pass;
// one that was done is never due again, and the history (unique per player
// and due time) and the order's key refuse a second one.
import {
	AUTO_EXCHANGE_MAX_REFUSALS,
	type AutoExchangeRunState,
	gemsAboveKeep,
} from "@hype/contracts/auto-exchange";
import { DomainError } from "@hype/contracts/errors";
import { fullCents, fullNumber } from "@hype/contracts/number-format";
import {
	AutoExchangeModel,
	AutoExchangeRunModel,
	mongoose,
	ProfileModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import { formatUtcDateTime } from "@hype/db/lib/utc-week";
import { InsufficientFunds } from "@hype/db/lib/wallet";

import { assertNotBanned } from "../core/bans";
import { notify } from "../core/notifications";
import { type AutoExchangeLean, dueAfter, ruleOf } from "./auto-exchange";
import { SELL_GEM_CREDIT_CENTS } from "./constants";
import { CommerceError } from "./errors";
import { sellGems } from "./exchange";
import type { ClientSession, ObjectId } from "./types";
import { getProfileByUserId } from "./users";

const HREF = "/bank/exchange#auto";
/** One gem is worth less than the player agreed to: only they can go on. */
const RATE_CHANGED = "RATE_CHANGED";

/** `waiting`: not enough gems yet. `gone`: turned off, changed or done. */
type Outcome = AutoExchangeRunState | "gone" | "paused" | "waiting";

export interface AutoExchangeTotals {
	done: number;
	/** What went wrong for reasons of ours; those are tried again. */
	errors: string[];
	paused: number;
	refused: number;
	skipped: number;
}

/** A rule that is on, with the time it is due. */
type Due = AutoExchangeLean & { nextRunAt: Date };

/** The rule while it is still on for this due time and has no run for it. */
async function stillDue(due: Due, session: ClientSession): Promise<Due | null> {
	const rule = await AutoExchangeModel.findOne(
		{ _id: due._id, nextRunAt: due.nextRunAt, status: "on" },
		null,
		{ session }
	).lean<Due>();
	return rule;
}

/** Move the rule on. Conflicts with a player who is turning it off right now. */
async function moveOn(
	due: Due,
	set: Partial<
		Pick<
			AutoExchangeLean,
			"lastRunAt" | "nextRunAt" | "pausedReason" | "refusals" | "status"
		>
	>,
	session: ClientSession
): Promise<void> {
	await AutoExchangeModel.updateOne(
		{ _id: due._id, nextRunAt: due.nextRunAt, status: "on" },
		{ $set: set },
		{ session }
	);
}

async function record(
	due: Due,
	now: Date,
	run: {
		creditsCents?: number;
		gems?: number;
		message?: string;
		orderId?: ObjectId;
		reason?: string;
		state: AutoExchangeRunState;
	},
	session: ClientSession
): Promise<void> {
	await AutoExchangeRunModel.create(
		[{ ...run, at: now, dueAt: due.nextRunAt, userId: due.userId }],
		{ session }
	);
}

const enough = (rule: AutoExchangeLean, gems: number): boolean =>
	rule.kind !== "threshold" || gems >= rule.threshold;

function convert(due: Due, now: Date): Promise<Outcome> {
	return withTransaction(async (session): Promise<Outcome> => {
		const rule = await stillDue(due, session);
		if (!rule) {
			return "gone";
		}
		const { userId } = rule;
		const profile = await getProfileByUserId(userId, session);
		const balance = profile.gems ?? 0;
		if (!enough(rule, balance)) {
			return "waiting";
		}
		const next = dueAfter(ruleOf(rule), now, now);
		await moveOn(
			rule,
			{ lastRunAt: now, nextRunAt: next, refusals: 0 },
			session
		);
		const already = await AutoExchangeRunModel.exists({
			dueAt: rule.nextRunAt,
			userId,
		}).session(session);
		if (already) {
			return "gone";
		}
		await assertNotBanned(
			{ steamId: profile.steamId, userId },
			[],
			now,
			session
		);
		if (SELL_GEM_CREDIT_CENTS < rule.rateCents) {
			throw new CommerceError(
				409,
				RATE_CHANGED,
				`One gem is now ${fullCents(SELL_GEM_CREDIT_CENTS)} credits, not the ${fullCents(rule.rateCents)} credits you agreed to.`
			);
		}
		const gems = gemsAboveKeep(balance, rule.keep);
		if (gems === 0) {
			await record(
				rule,
				now,
				{
					message: rule.keep
						? `You had no gems above the ${fullNumber(rule.keep)} you keep.`
						: "You had no gems.",
					state: "skipped",
				},
				session
			);
			return "skipped";
		}
		const { creditsCents, order } = await sellGems(
			userId,
			gems,
			`auto-exchange:${rule.nextRunAt.toISOString()}`,
			session
		);
		await record(
			rule,
			now,
			{
				creditsCents,
				gems,
				orderId: new mongoose.Types.ObjectId(order.id),
				state: "done",
			},
			session
		);
		await notify(
			{
				href: HREF,
				message: `Your automatic exchange turned ${fullNumber(gems)} gems into ${fullCents(creditsCents)} credits. You can change it or turn it off on the Exchange page.`,
				payload: { orderId: order.id },
				recipientId: userId,
				title: "Gems converted",
				type: "exchange.auto.done",
			},
			session
		);
		return "done";
	});
}

/** A rule of the exchange said no; anything else is ours to fix. */
function refusalOf(error: unknown): { code: string; message: string } | null {
	if (error instanceof DomainError && error.status < 500) {
		return error;
	}
	return error instanceof InsufficientFunds
		? { code: error.code, message: `${error.message}.` }
		: null;
}

/** Nothing was converted: say why, and pause after too many in a row. */
function refuse(
	due: Due,
	now: Date,
	{ code, message }: { code: string; message: string }
): Promise<Outcome> {
	return withTransaction(async (session): Promise<Outcome> => {
		const rule = await stillDue(due, session);
		if (!rule) {
			return "gone";
		}
		const refusals = rule.refusals + 1;
		const pause =
			code === RATE_CHANGED || refusals >= AUTO_EXCHANGE_MAX_REFUSALS;
		const next = dueAfter(ruleOf(rule), now, now);
		await moveOn(
			rule,
			pause
				? {
						lastRunAt: now,
						nextRunAt: null,
						pausedReason: message,
						refusals,
						status: "paused",
					}
				: { lastRunAt: now, nextRunAt: next, refusals },
			session
		);
		await record(
			rule,
			now,
			{ message, reason: code, state: "refused" },
			session
		);
		await notify(
			{
				href: HREF,
				message: pause
					? `No gems were converted: ${message} Your automatic exchange is paused until you turn it on again.`
					: `No gems were converted: ${message} It tries again after ${formatUtcDateTime(next)}.`,
				payload: { reason: code },
				recipientId: rule.userId,
				title: pause
					? "Automatic exchange paused"
					: "Automatic exchange skipped",
				type: pause ? "exchange.auto.paused" : "exchange.auto.refused",
			},
			session
		);
		return pause ? "paused" : "refused";
	});
}

/** One due time of one player. */
async function runOne(due: Due, now: Date): Promise<Outcome> {
	if (due.kind === "threshold") {
		// Most of these wait for gems: look before opening a transaction.
		const profile = await ProfileModel.findOne(
			{ userId: due.userId },
			{ gems: 1 }
		).lean<{ gems?: number }>();
		if (!enough(due, profile?.gems ?? 0)) {
			return "waiting";
		}
	}
	try {
		return await convert(due, now);
	} catch (error) {
		const refusal = refusalOf(error);
		if (!refusal) {
			throw error;
		}
		return await refuse(due, now, refusal);
	}
}

/** Every exchange that is due at `now`; one player's trouble stops nobody else. */
export async function runAutoExchanges(
	now = new Date(),
	signal?: AbortSignal
): Promise<AutoExchangeTotals> {
	const totals: AutoExchangeTotals = {
		done: 0,
		errors: [],
		paused: 0,
		refused: 0,
		skipped: 0,
	};
	const due = AutoExchangeModel.find({
		nextRunAt: { $lte: now },
		status: "on",
	})
		.lean<Due>()
		.cursor();
	for await (const rule of due) {
		if (signal?.aborted) {
			break;
		}
		try {
			const outcome = await runOne(rule, now);
			if (outcome !== "gone" && outcome !== "waiting") {
				totals[outcome] += 1;
			}
		} catch (error) {
			totals.errors.push(
				`${String(rule._id)}: ${error instanceof Error ? error.message : String(error)}`
			);
		}
	}
	return totals;
}
