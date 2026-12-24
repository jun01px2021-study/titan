// The `contracts` snapshot section (legacy ConTracker): every contract the
// player holds with its tasks, rules and rewards (#1858), the places they
// have, and `active`, the one contract for a plugin that reads only one.
import {
	type ContractsSection,
	DEFAULT_CONTRACT_PLACES,
} from "@hype/game-contract";

import { bonusRewardViews } from "../../player-contracts/rewards";
import { taskWaits } from "../../player-contracts/targets";
import type { SectionLoadCtx } from "../core/registry";
import { moduleCodes, unix } from "./caps";
import { contractPlaces } from "./config";
import {
	type HeldRun,
	heldRuns,
	type Id,
	rewardViewsOf,
	runClock,
	singleRun,
	type TaskRow,
	tasksByOwner,
} from "./contract-info";
import { authorFor } from "./guild-author";
import { taskFilterOn } from "./player-jobs";
import { bonusCentsOf, isBonus } from "./steps";
import { taskObjectives } from "./task-objective";

type ContractView = ContractsSection["list"][number];

async function viewOf(
	ctx: SectionLoadCtx,
	{ info, run }: HeldRun,
	tasks: TaskRow[],
	modules: Map<string, string>
): Promise<ContractView> {
	const kind = info.scoreGoal > 0 ? "score" : "tasks";
	const [author, names, rewards, bonuses] = await Promise.all([
		authorFor(info.author, ctx.userId),
		taskObjectives(tasks, modules, kind),
		rewardViewsOf(info),
		info.player ? bonusRewardViews(tasks, "run") : [],
	]);
	return {
		acceptedAt: unix(run.acceptedAt),
		author,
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
		rewards: [...rewards, ...bonuses],
		runId: String(run._id),
		score: Math.max(0, Math.floor(run.score ?? 0)),
		status: run.status === "complete" ? "complete" : "active",
		tasks: tasks.map((t, i) => ({
			...(isBonus(t) ? { bonus: true } : {}),
			// Only these still count once the run is done (openEntries).
			...(info.player && bonusCentsOf(t) > 0
				? { bonusCents: bonusCentsOf(t) }
				: {}),
			// The plugin loads the run again when a rule it lacked arrives.
			...(taskWaits(tasks, i)
				? {}
				: { filter: taskFilterOn(t, ctx.server, modules) }),
			goal: Math.max(0, Math.floor(t.goal ?? 0)),
			id: String(t._id),
			module: modules.get(String(t.lawModuleId)) ?? "",
			name: names[i] ?? "",
			progress: Math.max(0, Math.floor(t.progress ?? 0)),
		})),
		tier: info.tier,
		timeLimit: info.timeLimit,
	};
}

export async function loadContractsSection(
	ctx: SectionLoadCtx
): Promise<ContractsSection> {
	if (!ctx.userId) {
		return { active: null, list: [], places: DEFAULT_CONTRACT_PLACES };
	}
	const userId = ctx.userId as Id;
	const [held, places] = await Promise.all([
		heldRuns(userId),
		contractPlaces(userId, new Date()),
	]);
	const tasks = await tasksByOwner({
		runId: { $in: held.map(({ run }) => run._id) },
	});
	const modules = await moduleCodes(
		[...tasks.values()].flat().map((t) => t.lawModuleId)
	);
	const list = await Promise.all(
		held.map((h) => viewOf(ctx, h, tasks.get(String(h.run._id)) ?? [], modules))
	);
	const single = singleRun(held);
	return {
		active: (single && list[held.indexOf(single)]) ?? null,
		list,
		places,
	};
}
