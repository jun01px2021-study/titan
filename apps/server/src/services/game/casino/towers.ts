// Towers (legacy titan/casino/tower.sp, rows 161–162). The legacy plugin
// generated the bomb layout in memory; here the server owns the ladder: the
// layout of every row is derived from a seed committed at start
// (HMAC(serverSeed, `${runId}:${row}`)), so the plugin can never peek or
// replay, and every step is one exactly-once event. A run costs Lucky Coins only
// and pays credits by the rows cleared (TOWERS_PAY, #1770); a run with a credit
// stake is from before and pays by its multiplier.
import { GameTowerRunModel } from "@hype/db";
import { rollInt } from "@hype/db/lib/fair";
import {
	TOWERS_LUCKY_COINS,
	TOWERS_PAY,
	TOWERS_RULES,
	type TowersCashoutPayload,
	type TowersCashoutResult,
	type TowersDifficulty,
	type TowersStartPayload,
	type TowersStartResult,
	type TowersStepPayload,
	type TowersStepResult,
	towersCoinPay,
	towersMultiplier,
	towersPayout,
	towersRows,
} from "@hype/game-contract";

import type { EventCtx } from "../core/registry";
import {
	actor,
	commitSeed,
	eventSettlement,
	newObjectId,
	payOut,
	requireCoins,
	requireOpenStakes,
	takeStake,
} from "./common";
import { refundTowerRun } from "./escrow";

/** Bomb columns (1-based) of a row (0-based) of a run. */
export function rowBombs(
	difficulty: TowersDifficulty,
	serverSeed: string,
	clientSeed: string,
	row: number
): number[] {
	const { bombs, columns } = TOWERS_RULES[difficulty];
	const pickedColumn = rollInt(serverSeed, clientSeed, row, columns) + 1;
	if (bombs === 1) {
		// easy / medium: the rolled column is the bomb.
		return [pickedColumn];
	}
	// hard: the rolled column is the only safe staircase.
	return Array.from({ length: columns }, (_, i) => i + 1).filter(
		(c) => c !== pickedColumn
	);
}

function layoutOf(
	difficulty: TowersDifficulty,
	serverSeed: string,
	clientSeed: string,
	totalRows: number
) {
	return Array.from({ length: totalRows }, (_, row) => ({
		bombs: rowBombs(difficulty, serverSeed, clientSeed, row),
	}));
}

/** Multiplier (tenths, 0 for a Lucky Coins run) and credits (cents) of a run after `cleared` rows. */
function payOf(
	difficulty: TowersDifficulty,
	stakeCents: number,
	cleared: number
): { multiplier: number; payoutCents: number } {
	if (stakeCents <= 0) {
		return { multiplier: 0, payoutCents: towersCoinPay(difficulty, cleared) };
	}
	const multiplier = towersMultiplier(difficulty, cleared);
	return { multiplier, payoutCents: towersPayout(stakeCents, multiplier) };
}

export async function applyTowersStart(
	ctx: EventCtx,
	p: TowersStartPayload
): Promise<TowersStartResult> {
	const me = actor(ctx);
	const stakeCents = p.stakeCents ?? 0;
	requireOpenStakes(ctx, stakeCents);
	const { session } = ctx;
	// Starting again cancels the previous run (legacy "Your previous game session has
	// been cancelled"); what it cost is given back instead of being forfeited.
	const active = await GameTowerRunModel.findOne(
		{ status: "active", userId: me.userId },
		{ _id: 1 },
		{ session }
	).lean();
	const replaced = active
		? await refundTowerRun(
				eventSettlement(ctx),
				active._id,
				"replaced",
				ctx.occurredAt
			)
		: null;
	await requireCoins(ctx, me, TOWERS_LUCKY_COINS);
	const runId = newObjectId();
	const seed = commitSeed(String(runId));
	const balances = await takeStake(
		eventSettlement(ctx, { runId: String(runId) }),
		me,
		stakeCents,
		TOWERS_LUCKY_COINS
	);
	const totalRows =
		stakeCents > 0
			? towersRows(p.difficulty, stakeCents)
			: TOWERS_PAY[p.difficulty].length;
	await GameTowerRunModel.create(
		[
			{
				_id: runId,
				...seed,
				cleared: 0,
				difficulty: p.difficulty,
				installId: ctx.install.installId,
				lastEventAt: ctx.occurredAt,
				luckyCoins: TOWERS_LUCKY_COINS,
				serverId: ctx.server._id,
				sessionId: ctx.sessionId ?? "",
				stakeCents,
				startEventId: ctx.eventId,
				startedAt: ctx.occurredAt,
				status: "active",
				steamId: me.steamId,
				totalRows,
				userId: me.userId,
			},
		],
		{ session }
	);
	ctx.audit({ runId: String(runId), stakeCents });
	const rules = TOWERS_RULES[p.difficulty];
	return {
		balanceCents: balances.credits,
		columns: rules.columns,
		difficulty: p.difficulty,
		luckyCoins: balances.luckycoins,
		multipliers: stakeCents > 0 ? rules.multipliers.slice(0, totalRows) : [],
		payouts: Array.from(
			{ length: totalRows },
			(_, row) => payOf(p.difficulty, stakeCents, row + 1).payoutCents
		),
		replacedRefundCents: replaced?.cents ?? 0,
		replacedRefundCoins: replaced?.coins ?? 0,
		runId: String(runId),
		serverSeedHash: seed.serverSeedHash,
		stakeCents,
		totalRows,
	};
}

async function loadActiveRun(ctx: EventCtx, runId: string) {
	const me = actor(ctx);
	const run = await GameTowerRunModel.findOne(
		{ _id: runId, userId: me.userId },
		null,
		{ session: ctx.session }
	)
		.select("+serverSeed")
		.lean();
	if (!run) {
		return ctx.reject("RUN_NOT_FOUND", "Unknown towers run");
	}
	if (run.status !== "active") {
		ctx.reject("RUN_NOT_ACTIVE", "This towers run has ended");
	}
	return { me, run };
}

export async function applyTowersStep(
	ctx: EventCtx,
	p: TowersStepPayload
): Promise<TowersStepResult> {
	const { me, run } = await loadActiveRun(ctx, p.runId);
	const difficulty = run.difficulty as TowersDifficulty;
	if (p.column > TOWERS_RULES[difficulty].columns) {
		ctx.reject("INVALID_COLUMN", "This staircase does not exist");
	}
	const bombs = rowBombs(
		difficulty,
		run.serverSeed,
		run.clientSeed,
		run.cleared
	);
	const safe = !bombs.includes(p.column);
	const cleared = safe ? run.cleared + 1 : run.cleared;
	const finished = safe && cleared >= run.totalRows;
	const pay = payOf(difficulty, run.stakeCents, cleared);
	const payoutCents = finished ? pay.payoutCents : 0;
	let status: TowersStepResult["status"] = "active";
	if (!safe) {
		status = "lost";
	} else if (finished) {
		status = "cashedOut";
	}
	const updated = await GameTowerRunModel.findOneAndUpdate(
		{ _id: run._id, cleared: run.cleared, status: "active" },
		{
			$push: { picks: p.column },
			$set: {
				cleared,
				lastEventAt: ctx.occurredAt,
				payoutCents,
				status,
				...(status === "active" ? {} : { endedAt: ctx.occurredAt }),
			},
		},
		{ session: ctx.session }
	).lean();
	if (!updated) {
		return ctx.retry("RUN_CHANGED", 500);
	}
	const s = eventSettlement(ctx, { runId: p.runId });
	const { credits } = await payOut(s, me, { cents: payoutCents, coins: 0 });
	if (payoutCents > run.stakeCents) {
		ctx.budget("creditsOutCents", payoutCents - run.stakeCents);
	}
	ctx.audit({ cleared, runId: p.runId, status });
	return {
		balanceCents: credits,
		cleared,
		column: p.column,
		layout:
			status === "active"
				? null
				: layoutOf(difficulty, run.serverSeed, run.clientSeed, run.totalRows),
		multiplier: pay.multiplier,
		payoutCents,
		rowBombs: bombs,
		runId: p.runId,
		safe,
		stakeCents: run.stakeCents,
		status,
		totalRows: run.totalRows,
	};
}

export async function applyTowersCashout(
	ctx: EventCtx,
	p: TowersCashoutPayload
): Promise<TowersCashoutResult> {
	const { me, run } = await loadActiveRun(ctx, p.runId);
	const difficulty = run.difficulty as TowersDifficulty;
	const { multiplier, payoutCents } = payOf(
		difficulty,
		run.stakeCents,
		run.cleared
	);
	// Left before the first row: nothing was won and the coins come back.
	const refundedCoins =
		run.stakeCents > 0 || run.cleared > 0 ? 0 : run.luckyCoins;
	const updated = await GameTowerRunModel.findOneAndUpdate(
		{ _id: run._id, cleared: run.cleared, status: "active" },
		{
			$set: {
				endedAt: ctx.occurredAt,
				lastEventAt: ctx.occurredAt,
				payoutCents,
				status: "cashedOut",
			},
		},
		{ session: ctx.session }
	).lean();
	if (!updated) {
		return ctx.retry("RUN_CHANGED", 500);
	}
	const { credits } = await payOut(
		eventSettlement(ctx, { runId: p.runId }),
		me,
		{ cents: payoutCents, coins: refundedCoins }
	);
	if (payoutCents > run.stakeCents) {
		ctx.budget("creditsOutCents", payoutCents - run.stakeCents);
	}
	ctx.audit({ cleared: run.cleared, payoutCents, runId: p.runId });
	return {
		balanceCents: credits,
		cleared: run.cleared,
		difficulty,
		layout: layoutOf(difficulty, run.serverSeed, run.clientSeed, run.totalRows),
		multiplier,
		payoutCents,
		refundedCoins,
		runId: p.runId,
		stakeCents: run.stakeCents,
	};
}
