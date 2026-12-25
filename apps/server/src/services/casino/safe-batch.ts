// Break the Safe batch tries (#1199): one request tries up to SAFE_BATCH_MAX
// codes on the active safe in one transaction. Every code is charged,
// recorded and counted exactly like a single try (safe.ts chargeAttempt:
// ledger entry, attempt row, bts_tried), at the same cost and odds. The batch
// stops at the first winning code, when the safe explodes, or when the lucky
// coins run out; an error rolls the whole batch back, so nothing is charged.
// The answer is also kept as a finished bulk job (#1721).
import {
	SAFE_BATCH_MAX,
	type SafeBatchResult,
	type SafeBatchStop,
} from "@hype/contracts/casino";
import {
	ProfileModel,
	SAFE_RULES,
	SafeAttemptModel,
	SafeModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { newJobId, recordFinished } from "../bulk-jobs/record";
import {
	affordableUnits,
	batchCount,
	batchTake,
	eachInOrder,
	pickFree,
	withRetries,
} from "../core/batch-action";
import { ordinal } from "./common";
import { CasinoError } from "./errors";
import {
	type Actor,
	announceExplosion,
	chargeAttempt,
	ensureActiveSafe,
	explodeSafe,
	type SafeDoc,
	unlockSafe,
} from "./safe";
import { bonusOf, safeLoot } from "./safe-bonus";
import type { Session } from "./types";

/** Random picks retry this often when another player took a picked code first. */
const PICK_ROUNDS = 3;

/**
 * `want` distinct random codes nobody tried yet (crypto RNG), fewer when
 * fewer are left. Same uniform pick as the web's random code button.
 */
export function pickUntried(
	tried: ReadonlySet<number>,
	want: number
): number[] {
	return pickFree(0, SAFE_RULES.codeSpace, tried, want);
}

export interface BatchPlan {
	exploded: boolean;
	/** Failed tries (each adds SAFE_RULES.failIncrement to the pot). */
	fails: number;
	stop: SafeBatchStop | null;
	tried: number[];
	won: boolean;
}

/**
 * Which codes run, in order, with the single-try rules: a win ends the batch;
 * a failed try explodes the safe when the pot before it + $5 reaches $50,000
 * (safe.ts failAttempt); no code runs past what the player can pay for.
 */
export function planBatch(
	safe: { code: number; pot: number },
	codes: readonly number[],
	affordable: number
): BatchPlan {
	const tried: number[] = [];
	let { pot } = safe;
	for (const code of codes) {
		if (tried.length >= affordable) {
			return {
				exploded: false,
				fails: tried.length,
				stop: "balance",
				tried,
				won: false,
			};
		}
		tried.push(code);
		if (code === safe.code) {
			return {
				exploded: false,
				fails: tried.length - 1,
				stop: "won",
				tried,
				won: true,
			};
		}
		const before = pot;
		pot += SAFE_RULES.failIncrement;
		if (before + SAFE_RULES.failExplodeMargin >= SAFE_RULES.explodeAt) {
			return {
				exploded: true,
				fails: tried.length,
				stop: "exploded",
				tried,
				won: false,
			};
		}
	}
	return {
		exploded: false,
		fails: tried.length,
		stop: null,
		tried,
		won: false,
	};
}

export interface BatchInput {
	/** Or these exact codes, in order. */
	codes?: number[];
	/** Random untried codes to try (1..SAFE_BATCH_MAX). */
	count?: number;
}

function checkInput(input: BatchInput): number {
	const { codes, count } = input;
	if ((codes === undefined) === (count === undefined)) {
		throw new CasinoError(
			400,
			"INVALID_BATCH",
			"Send a count or a list of codes."
		);
	}
	const size = batchCount(
		codes ? codes.length : (count ?? 0),
		SAFE_BATCH_MAX,
		() =>
			new CasinoError(
				400,
				"INVALID_BATCH",
				`A batch tries 1 to ${SAFE_BATCH_MAX} codes.`
			)
	);
	if (codes) {
		for (const code of codes) {
			if (!Number.isInteger(code) || code < 0 || code >= SAFE_RULES.codeSpace) {
				throw new CasinoError(400, "INVALID_CODE", "Codes are 0000-9999.");
			}
		}
		if (new Set(codes).size !== codes.length) {
			throw new CasinoError(
				400,
				"INVALID_BATCH",
				"A code is in the batch twice."
			);
		}
	}
	return size;
}

function batchMessage(
	plan: BatchPlan,
	requested: number,
	won: SafeDoc | null
): string {
	if (won) {
		const code = String(plan.tried.at(-1)).padStart(4, "0");
		return `Code ${code} unlocked the ${ordinal(won.number)} safe. You earned ${safeLoot(won)}`;
	}
	const n = plan.tried.length;
	const none =
		n === 1 ? "The code did not work." : `None of the ${n} codes worked.`;
	if (plan.stop === "exploded") {
		return `${none} The safe exploded! A new one has spawned.`;
	}
	if (plan.stop === "balance") {
		return `${none} Out of lucky coins after ${n} of ${requested}.`;
	}
	if (plan.stop === "codes") {
		return `${none} No untried codes were left on this safe.`;
	}
	return none;
}

/** The active safe (with its code) and how many tries the player can pay for. */
async function loadBatch(
	user: Actor,
	session: Session,
	expectedSafeId?: string
) {
	const safe = await SafeModel.findOne({ status: "active" })
		.select("+code")
		.session(session)
		.lean<SafeDoc>();
	if (!safe) {
		throw new CasinoError(409, "NO_ACTIVE_SAFE", "No active safe.");
	}
	if (expectedSafeId && String(safe._id) !== expectedSafeId) {
		throw new CasinoError(
			409,
			"SAFE_CHANGED",
			"This safe has already ended. A new safe has spawned."
		);
	}
	const profile = await ProfileModel.findOne(
		{ userId: user.id },
		{ luckycoins: 1 },
		{ session }
	).lean<{ luckycoins?: number }>();
	const luckycoins = profile?.luckycoins ?? 0;
	const affordable = affordableUnits(luckycoins, SAFE_RULES.attemptCost);
	if (affordable < 1) {
		throw new CasinoError(
			400,
			"INSUFFICIENT",
			"You need 5 lucky coins to attempt a code."
		);
	}
	return { affordable, luckycoins, safe };
}

/** The given codes (none tried yet) or random untried ones. */
async function batchCodes(
	safe: SafeDoc,
	input: BatchInput,
	want: number,
	session: Session
): Promise<number[]> {
	const rows = await SafeAttemptModel.find(
		{ safeId: safe._id },
		{ _id: 0, code: 1 }
	)
		.session(session)
		.lean<{ code: number }[]>();
	const tried = new Set(rows.map((r) => r.code));
	if (input.codes?.some((c) => tried.has(c))) {
		throw new CasinoError(
			409,
			"CODE_TRIED",
			"A code in this batch has already been tried on this safe."
		);
	}
	const codes = input.codes ?? pickUntried(tried, want);
	if (codes.length === 0) {
		throw new CasinoError(
			409,
			"NO_CODES_LEFT",
			"Every code on this safe has been tried."
		);
	}
	return codes;
}

/** The failed tries move the pot and the attempt count like single tries. */
async function addFails(safe: SafeDoc, fails: number, session: Session) {
	if (fails === 0) {
		return safe.pot;
	}
	const updated = await SafeModel.findOneAndUpdate(
		{ _id: safe._id, status: "active" },
		{
			$inc: {
				attemptCount: fails,
				pot: fails * SAFE_RULES.failIncrement,
			},
		},
		{ returnDocument: "after", session }
	).lean<SafeDoc>();
	if (!updated) {
		throw new CasinoError(409, "SAFE_CHANGED", "This safe already ended.");
	}
	return updated.pot;
}

/** Keeps the answer as a finished job, in the batch's own transaction. */
async function keepResult(
	user: Actor,
	result: SafeBatchResult & { jobId: string },
	session: Session
): Promise<SafeBatchResult> {
	await recordFinished(
		{
			detail: { kind: "safe", result },
			done: result.codes.length,
			jobId: result.jobId,
			total: result.requested,
			userId: user.id,
		},
		session
	);
	return result;
}

async function runBatch(
	user: Actor,
	input: BatchInput,
	requested: number,
	expectedSafeId?: string
): Promise<SafeBatchResult> {
	const { after, result } = await withTransaction(async (session) => {
		const loaded = await loadBatch(user, session, expectedSafeId);
		const { affordable, safe } = loaded;
		const codes = await batchCodes(
			safe,
			input,
			Math.min(requested, affordable),
			session
		);
		const plan = planBatch(safe, codes, affordable);
		if (plan.stop === null && plan.tried.length < requested) {
			// Random picks were cut to what the player can pay for, or to the
			// untried codes that were left.
			const { short } = batchTake(requested, {
				affordable,
				available: codes.length,
			});
			plan.stop = short === "supply" ? "codes" : "balance";
		}
		const balances = await eachInOrder(plan.tried, (code) =>
			chargeAttempt(user, safe, code, session)
		);
		const luckycoins = balances.at(-1) ?? loaded.luckycoins;
		const pot = await addFails(safe, plan.fails, session);
		const base = {
			codes: plan.tried,
			jobId: newJobId(),
			luckycoins,
			requested,
			spent: plan.tried.length * SAFE_RULES.attemptCost,
			stop: plan.stop,
		};
		if (plan.won) {
			const { won, announce } = await unlockSafe(user, safe, session);
			const unlocked = {
				...base,
				bonus: bonusOf(won),
				exploded: false,
				message: batchMessage(plan, requested, won),
				pot: won.pot,
				result: "unlocked" as const,
				safeNumber: won.number,
				winningCode: safe.code,
			};
			return {
				after: announce,
				result: await keepResult(user, unlocked, session),
			};
		}
		const boom = plan.exploded ? await explodeSafe(safe._id, session) : null;
		const failed = {
			...base,
			exploded: Boolean(boom),
			message: batchMessage(plan, requested, null),
			pot,
			result: "failed" as const,
			safeNumber: safe.number,
			winningCode: null,
		};
		return {
			after: boom ? () => announceExplosion(boom.exploded, boom.next) : null,
			result: await keepResult(user, failed, session),
		};
	});
	after?.();
	return result;
}

/**
 * Try a batch of codes on the active safe: `count` random untried codes or
 * the given `codes`, 5 lucky coins each, in one transaction (see the top of
 * this file). A random pick that loses a code to another player's try in the
 * meantime picks again.
 */
export async function tryBatch(
	user: Actor,
	input: BatchInput,
	expectedSafeId?: string
): Promise<SafeBatchResult> {
	const requested = checkInput(input);
	await ensureActiveSafe();
	return await withRetries(
		() => runBatch(user, input, requested, expectedSafeId),
		(error) =>
			!input.codes &&
			error instanceof CasinoError &&
			error.code === "CODE_TRIED",
		PICK_ROUNDS
	);
}
