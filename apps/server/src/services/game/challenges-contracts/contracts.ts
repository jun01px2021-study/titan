// Contracts / ConTracker (legacy titan/contract/*):
// - `contracts` snapshot section (the open run, its tasks and rewards);
// - `contracts.accept` / `contracts.abandon` / `contracts.turnIn` (immediate;
//   the website runs abandon and turn-in through `runSiteAction`);
// - `contract:<runId>:<taskId>` counters (task progress or score CP; x2 under a Contract Booster).
// Offers: ./contract-offers.ts. Overdue and expiry sweep: ./contract-sweep.ts.
// Player jobs (paid by their author) branch to ./player-jobs.ts: gates on
// accept, payout from escrow on turn-in (never the reward kernel), the slot
// back on abandon.
import {
	ContractRunModel,
	ContractTaskModel,
	GameContractSlotModel,
	type mongoose,
} from "@hype/db";
import { debit } from "@hype/db/lib/wallet";
import {
	CONTRACT_FEES,
	type ContractsSection,
	contractAbandonFeeCents,
	contractHasFees,
	type contractsAbandon,
	type contractsAccept,
	type contractsTurnIn,
	scoreHitCap,
} from "@hype/game-contract";
import type { z } from "zod";

import { countTurnIn } from "../../challenges/turn-in-goals";
import { guildPicksOf } from "../../guilds/guild-picks";
import { releasePlayerSlots } from "../../player-contracts/slots";
import { taskCountsOn } from "../../player-contracts/targets";
import { shareThings } from "../../social/moment-events-site";
import type {
	CounterEntryInput,
	CounterWindow,
	EventCtx,
	SectionLoadCtx,
} from "../core/registry";
import { dealFrontLegendDamage } from "../presentation-gamemodes/legends";
import { clampDelta, goalCap, isObjectId, moduleCodes, unix } from "./caps";
import {
	boostDelta,
	contractBoostFactor,
	trackedRun,
} from "./contract-booster";
import { checkAcceptGates } from "./contract-gates";
import {
	type ContractInfo,
	contractInfos,
	contractRewards,
	ledgerRefOf,
	openRun,
	rewardViewsOf,
	runClock,
	saveTaskProgress,
	tasksOf,
} from "./contract-info";
import { takeOffer } from "./contract-offers";
import { authorFor } from "./guild-author";
import {
	playerJobsAllowed,
	taskFilterOn,
	turnInPlayerJob,
} from "./player-jobs";
import { refuseRobotTasks } from "./players-only";
import { grantResolved } from "./rewards";
import { taskObjectives } from "./task-objective";

type Id = mongoose.Types.ObjectId;

const XP_REASON = "contract";

/* --------------------------------- section --------------------------------- */

export async function loadContractsSection(
	ctx: SectionLoadCtx
): Promise<ContractsSection> {
	if (!ctx.userId) {
		return { active: null };
	}
	const run = await openRun(ctx.userId);
	if (!(run?.acceptedAt && run.status)) {
		return { active: null };
	}
	const info = (await contractInfos([run.contractId])).get(
		String(run.contractId)
	);
	if (!info) {
		return { active: null };
	}
	const [tasks, rewards] = await Promise.all([
		tasksOf({ runId: run._id }),
		rewardViewsOf(info),
	]);
	const modules = await moduleCodes(tasks.map((t) => t.lawModuleId));
	const kind = info.scoreGoal > 0 ? "score" : "tasks";
	const names = await taskObjectives(tasks, modules, kind);
	return {
		active: {
			acceptedAt: unix(run.acceptedAt),
			author: await authorFor(info.author, ctx.userId),
			category: info.category,
			contractId: String(info.id),
			deadline: unix(runClock(run.acceptedAt, info).deadline),
			description: info.description,
			goal:
				kind === "score"
					? info.scoreGoal
					: tasks.reduce((n, t) => n + Math.max(0, t.goal ?? 0), 0),
			kind,
			level: info.level,
			name: info.name,
			rewards,
			runId: String(run._id),
			score: Math.max(0, Math.floor(run.score ?? 0)),
			status: run.status === "complete" ? "complete" : "active",
			tasks: tasks.map((t, i) => ({
				filter: taskFilterOn(t, ctx.server, modules),
				goal: Math.max(0, Math.floor(t.goal ?? 0)),
				id: String(t._id),
				module: modules.get(String(t.lawModuleId)) ?? "",
				name: names[i] ?? "",
				progress: Math.max(0, Math.floor(t.progress ?? 0)),
			})),
			tier: info.tier,
			timeLimit: info.timeLimit,
		},
	};
}

/* ---------------------------------- accept --------------------------------- */

export async function applyAccept(
	ctx: EventCtx,
	payload: z.infer<(typeof contractsAccept)["payload"]>
) {
	const userId = ctx.userId as Id;
	// Write the per-user slot first: concurrent accepts of one player conflict here.
	await GameContractSlotModel.updateOne(
		{ userId },
		{ $set: { userId } },
		{ session: ctx.session, upsert: true }
	);
	if (await openRun(userId, ctx.session)) {
		ctx.reject("ALREADY_ACTIVE", "You already have a contract active.");
	}
	// A contract the player's guild picked this week needs no board offer (#797).
	const pick = payload.contractId
		? (await guildPicksOf(userId, ctx.occurredAt, ctx.session)).find(
				(p) => String(p.contractId) === payload.contractId
			)
		: undefined;
	const offer = pick ? null : await takeOffer(ctx, payload);
	const contractId = pick?.contractId ?? offer?.contractId;
	if (!contractId) {
		ctx.reject("OFFER_GONE", "This contract is not available right now.");
	}
	const info = (await contractInfos([contractId], ctx.session, true)).get(
		String(contractId)
	);
	if (!info) {
		ctx.reject(
			"CONTRACT_DISABLED",
			"This contract is not available right now."
		);
	}
	await checkAcceptGates(ctx, userId, info);
	const templates = await tasksOf({ contractId, runId: null }, ctx.session);
	if (templates.length === 0) {
		ctx.reject("NO_TASKS", "Failed to fetch tasks for this contract.");
	}
	const [run] = await ContractRunModel.create(
		[
			{
				acceptedAt: ctx.occurredAt,
				category: info.category,
				contractId,
				offerId: offer?._id,
				playedSeconds: 0,
				score: 0,
				status: "active",
				steamId: ctx.steamId,
				userId,
			},
		],
		{ session: ctx.session }
	);
	if (!run) {
		throw new Error("contracts.accept: run insert failed");
	}
	await ContractTaskModel.insertMany(
		templates.map((t) => ({
			contractId,
			data: {
				...((t.data ?? {}) as Record<string, unknown>),
				templateId: String(t._id),
			},
			description: t.description ?? "",
			filter: t.filter,
			goal: t.goal ?? 0,
			lawModuleId: t.lawModuleId,
			progress: 0,
			runId: run._id,
		})),
		{ session: ctx.session }
	);
	await GameContractSlotModel.updateOne(
		{ userId },
		{ $set: { runId: run._id } },
		{ session: ctx.session }
	);
	ctx.touch(ctx.steamId as string, "contracts");
	return {
		...(info.acceptSound ? { acceptSound: info.acceptSound } : {}),
		author: await authorFor(info.author, userId),
		contractId: String(info.id),
		deadline: unix(runClock(ctx.occurredAt, info).deadline),
		level: info.level,
		name: info.name,
		runId: String(run._id),
	};
}

/* --------------------------------- abandon --------------------------------- */

/** What dropping a run costs at `at` (side contracts: nothing). */
export function dropFeeCents(
	acceptedAt: Date,
	info: Pick<ContractInfo, "category" | "level" | "timeLimit">,
	at: Date
): number {
	if (!contractHasFees(info.category)) {
		return 0;
	}
	const { deadline } = runClock(acceptedAt, info);
	const secondsLeft = Math.floor((deadline.getTime() - at.getTime()) / 1000);
	return contractAbandonFeeCents(secondsLeft, info.level);
}

export async function applyAbandon(
	ctx: EventCtx,
	payload: z.infer<(typeof contractsAbandon)["payload"]>
) {
	const userId = ctx.userId as Id;
	const run = await ContractRunModel.findOneAndUpdate(
		{ _id: payload.runId, status: "active", userId },
		{ $set: { status: "abandoned" } },
		{ projection: { acceptedAt: 1, contractId: 1 }, session: ctx.session }
	).lean();
	if (!run?.acceptedAt) {
		ctx.reject(
			"NOT_ACTIVE",
			"Unable to abandon contract as you are not on one."
		);
	}
	const info = (await contractInfos([run.contractId], ctx.session)).get(
		String(run.contractId)
	);
	const level = info?.level ?? 1;
	const fee = dropFeeCents(
		run.acceptedAt,
		info ?? { category: "job", level, timeLimit: 0 },
		ctx.occurredAt
	);
	if (fee > 0) {
		ctx.budget("creditsSpentCents", fee);
		const balance = await debit(userId, "credits", fee, {
			meta: { eventId: ctx.eventId, runId: String(run._id) },
			reason: `${ctx.origin === "site" ? "site" : "game"}:contracts.abandon`,
			ref: ledgerRefOf(ctx),
			session: ctx.session,
		});
		ctx.hot(ctx.steamId as string, "wallet.credits", balance);
	}
	if (info?.player) {
		// Abandon fee stays a sink (never paid to the author); the slot goes back.
		await releasePlayerSlots(info.id, ctx.receivedAt, ctx.session);
	}
	ctx.touch(ctx.steamId as string, "contracts");
	return {
		author: await authorFor(info?.author ?? "", userId),
		chargedCents: fee,
		level,
		name: info?.name ?? "",
	};
}

/* --------------------------------- turn in -------------------------------- */

export async function applyTurnIn(
	ctx: EventCtx,
	payload: z.infer<(typeof contractsTurnIn)["payload"]>
) {
	const userId = ctx.userId as Id;
	const run = await ContractRunModel.findOneAndUpdate(
		{ _id: payload.runId, status: "complete", userId },
		{ $set: { rewardedAt: ctx.occurredAt, status: "rewarded" } },
		{
			projection: { acceptedAt: 1, completedAt: 1, contractId: 1 },
			session: ctx.session,
		}
	).lean();
	if (!run) {
		ctx.reject("NOT_COMPLETE", "This contract is not ready to turn in.");
	}
	const info = (await contractInfos([run.contractId], ctx.session)).get(
		String(run.contractId)
	);
	ctx.touch(ctx.steamId as string, "contracts");
	if (info?.player) {
		return await turnInPlayerJob(ctx, { ...run, userId }, info);
	}
	const rewards = await contractRewards(run.contractId, ctx.session);
	const { granted, skipped } = await grantResolved(ctx, userId, rewards, {
		reason: "contracts.turnIn",
		xpReason: XP_REASON,
	});
	// Campaigns that count contracts turned in, like the Santa Hat's (#1628).
	await countTurnIn(ctx, userId);
	if (info?.category === "class") {
		const { session } = ctx;
		await shareThings("contract_done", userId, [{ name: info.name }], {
			session,
		});
	}
	return { name: info?.name ?? "", rewards: granted, skipped };
}

/* --------------------------------- counters -------------------------------- */

type RunTask = Awaited<ReturnType<typeof tasksOf>>[number];

interface RunProgress {
	changed: Set<number>;
	ignored: string[];
	progress: number[];
	score: number;
}

/** Apply counter entries to the in-memory task progress / score (no writes). */
function accumulate(
	ctx: EventCtx,
	run: { _id: Id; score?: number | null },
	info: ContractInfo,
	tasks: RunTask[],
	modules: Map<string, string>,
	entries: CounterEntryInput[],
	window: CounterWindow,
	boost = 1
): RunProgress {
	const index = new Map(tasks.map((t, i) => [String(t._id), i]));
	const out: RunProgress = {
		changed: new Set(),
		ignored: [],
		progress: tasks.map((t) => Math.max(0, Math.floor(t.progress ?? 0))),
		score: Math.max(0, Math.floor(run.score ?? 0)),
	};
	for (const entry of entries) {
		const [runId, taskId] = entry.parts;
		const ok =
			entry.parts.length === 2 &&
			runId === String(run._id) &&
			isObjectId(taskId);
		const i = ok ? index.get(taskId) : undefined;
		const task = i === undefined ? undefined : tasks[i];
		// A task limited to other servers (#1003) counts nothing here.
		if (i === undefined || !(task && taskCountsOn(task.data, ctx.server._id))) {
			out.ignored.push(entry.key);
			continue;
		}
		const goal = Math.max(0, Math.floor(task.goal ?? 0));
		const module = modules.get(String(task.lawModuleId)) ?? "";
		// Score hits are capped by the module's hit rate, task points by its cap
		// grown to the goal (#1128); a Contract Booster doubles what is left.
		const cap =
			info.scoreGoal > 0
				? scoreHitCap(module)
				: goalCap(ctx.server, module, goal);
		const n = boostDelta(
			clampDelta(ctx, entry.key, entry.delta, module, window, cap),
			boost
		);
		if (info.scoreGoal > 0) {
			// Each qualifying hit is worth the task's CP (legacy: score += task points).
			out.score = Math.min(info.scoreGoal, out.score + n * goal);
		} else {
			out.progress[i] = Math.min(goal, (out.progress[i] ?? 0) + n);
			out.changed.add(i);
		}
	}
	if (info.scoreGoal === 0) {
		out.score = out.progress.reduce((n, p) => n + p, 0);
	}
	return out;
}

function reportCompletion(
	ctx: EventCtx,
	run: { _id: Id; acceptedAt?: Date | null },
	info: ContractInfo,
	taskCount: number
) {
	const deadline = run.acceptedAt
		? runClock(run.acceptedAt, info).deadline
		: ctx.occurredAt;
	const secondsLeft = Math.floor(
		(deadline.getTime() - ctx.occurredAt.getTime()) / 1000
	);
	// Player jobs send no notice: the plugin turns it into finish_job* law
	// progress, and player jobs never count toward other objectives. The
	// touch below still moves the run to "complete" in the ConTracker.
	if (!info.player) {
		ctx.notice(ctx.steamId, "contracts.completed", {
			author: info.author,
			kind: info.scoreGoal > 0 ? "score" : "tasks",
			late: secondsLeft < -CONTRACT_FEES.overdueGraceSeconds,
			level: info.level,
			name: info.name,
			onTime: secondsLeft > 0,
			runId: String(run._id),
			taskCount,
		});
	}
	ctx.touch(ctx.steamId as string, "contracts");
}

/** `contract:<runId>:<taskId>` handler. */
export async function applyContractCounters(
	ctx: EventCtx,
	entries: CounterEntryInput[],
	window: CounterWindow
): Promise<{ ignored: string[] }> {
	const steamId = ctx.steamId as string;
	const run = ctx.userId ? await trackedRun(ctx.userId, ctx.session) : null;
	const info = run
		? (await contractInfos([run.contractId], ctx.session)).get(
				String(run.contractId)
			)
		: undefined;
	// A player job counts only where it may be paid: official servers, or
	// community ones once PLAYER_JOBS_COMMUNITY_ENABLED is on (#1174).
	if (!(run && info) || (info.player && !playerJobsAllowed(ctx.server))) {
		return { ignored: entries.map((e) => e.key) };
	}
	const tasks = await tasksOf({ runId: run._id }, ctx.session);
	const modules = await moduleCodes(
		tasks.map((t) => t.lawModuleId),
		ctx.session
	);
	const boost = await contractBoostFactor(ctx, run._id, Boolean(info.player));
	const may = await refuseRobotTasks(ctx, entries, tasks, modules);
	const { changed, ignored, progress, score } = accumulate(
		ctx,
		run,
		info,
		tasks,
		modules,
		may.allowed,
		window,
		boost
	);
	ignored.push(...may.refused);
	await saveTaskProgress(tasks, changed, progress, ctx.session);
	const complete =
		info.scoreGoal > 0
			? score >= info.scoreGoal
			: tasks.every((t, i) => (progress[i] ?? 0) >= Math.max(0, t.goal ?? 0));
	const counted = ignored.length < entries.length;
	// Always written: concurrent counter batches of one run conflict on this document.
	await ContractRunModel.updateOne(
		{ _id: run._id, status: "active" },
		{
			$set: {
				score,
				...(counted ? { lastProgressAt: ctx.occurredAt } : {}),
				...(complete
					? { completedAt: ctx.occurredAt, status: "complete" }
					: {}),
			},
		},
		{ session: ctx.session }
	);
	if (complete) {
		reportCompletion(ctx, run, info, tasks.length);
		if (!info.player) {
			await dealFrontLegendDamage(ctx, "finish_contract", 1);
		}
		return { ignored };
	}
	ctx.hot(steamId, "contracts.active.score", score);
	for (const i of changed) {
		ctx.hot(steamId, `contracts.active.tasks.${i}.progress`, progress[i] ?? 0);
	}
	return { ignored };
}
