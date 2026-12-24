// What the editor of daily contracts (#1699) holds while staff type, and what
// it sends. The objective is a task of the contract designer. Pure,
// unit-tested; the server checks the same again and has the last word.
import {
	DAILY_CONTRACT_LIMITS as D,
	type DailyFrequency,
	type DailyRarity,
	type DailyScope,
	dailyGoalRange,
} from "@hype/contracts/daily-contract-rules";
import type {
	DailyContractBody,
	DailyContractForEdit,
} from "@hype/contracts/daily-contracts";
import { isPlayerContractLawCode } from "@hype/contracts/player-contract-rules";
import type { PlayerContractOptions } from "@hype/contracts/player-contracts";

import {
	goalProblem,
	newTask,
	offeredTask,
	type TaskDraft,
	taskDraft,
	taskInput,
} from "@/components/player-contracts/designer/draft";
import { formatNumberFull } from "@/lib/format";

/** The API of the editor. */
export const DAILY_ADMIN = "/api/progression/admin/quests";

export interface DailyDraft {
	battlepassXp: string;
	description: string;
	enabled: boolean;
	frequency: DailyFrequency;
	gems: string;
	/** Typed goal of a kept objective; a picked one has its own. */
	goal: string;
	hard: boolean;
	/** False: the usual reward of its difficulty. */
	ownReward: boolean;
	/** Only for Titan+ members (#370). */
	plusOnly: boolean;
	/** In place of `hard` (#193). Null: none. */
	rarity: DailyRarity | null;
	/** Who fills it: each player, or a group together (#196). */
	scope: DailyScope;
	/** Null: the objective stays as it is stored. */
	task: TaskDraft | null;
	/** Hours, as typed; empty: no time limit. */
	timeLimitHours: string;
	xp: string;
}

const WHOLE = /^\d{1,9}$/;

const whole = (text: string): number | null =>
	WHOLE.test(text.trim()) ? Number(text.trim()) : null;

/** An amount of a reward: an empty field is none. */
const amount = (text: string): number | null =>
	text.trim() === "" ? 0 : whole(text);

const same = (a: unknown, b: unknown) =>
	JSON.stringify(a) === JSON.stringify(b);

/** The first objective of a new contract; null while the game offers none. */
export function blankTask(
	modules: PlayerContractOptions["modules"]
): TaskDraft | null {
	const codes = modules.map((m) => m.code).filter(isPlayerContractLawCode);
	const code = codes.includes("kill") ? "kill" : codes[0];
	return code ? newTask(code) : null;
}

export const newDraft = (
	modules: PlayerContractOptions["modules"]
): DailyDraft => ({
	battlepassXp: "",
	description: "",
	enabled: true,
	frequency: "normal",
	gems: "",
	goal: "",
	hard: false,
	ownReward: false,
	plusOnly: false,
	rarity: null,
	scope: "player",
	task: blankTask(modules),
	timeLimitHours: "",
	xp: "",
});

/** The stored objective, when the pickers can show every part of it. */
function savedTask(
	{ goal, task }: DailyContractForEdit,
	options: PlayerContractOptions
): TaskDraft | null {
	const kept = task && taskDraft({ ...task, goal });
	const offered = task && offeredTask({ ...task, goal }, options);
	return same(kept, offered) ? kept : null;
}

export const savedDraft = (
	saved: DailyContractForEdit,
	options: PlayerContractOptions
): DailyDraft => ({
	battlepassXp: String(saved.pay?.battlepassXp ?? ""),
	description: saved.description,
	enabled: saved.enabled,
	frequency: saved.frequency,
	gems: String(saved.pay?.gems ?? ""),
	goal: String(saved.goal),
	hard: saved.hard,
	ownReward: saved.pay !== null,
	plusOnly: saved.plusOnly,
	rarity: saved.rarity,
	scope: saved.scope,
	task: savedTask(saved, options),
	timeLimitHours: String(saved.timeLimitHours ?? ""),
	xp: String(saved.pay?.xp ?? ""),
});

/** What to do and where, without the goal. */
function objectiveOf(task: TaskDraft): NonNullable<DailyContractBody["task"]> {
	const { goal: _goal, servers: _servers, ...objective } = taskInput(task);
	return objective;
}

/** Whether staff picked another objective than the one it started with. */
export const objectiveChanged = (
	draft: DailyDraft,
	start: DailyDraft
): boolean =>
	!same(
		draft.task && objectiveOf(draft.task),
		start.task && objectiveOf(start.task)
	);

/**
 * The request of a draft. `from`: the contract being edited or copied. Its
 * objective goes back as "keep it" while nobody touched it, so parts the
 * pickers do not know are never lost.
 */
export function dailyBody({
	draft,
	endsAt,
	from,
	start,
	startsAt,
}: {
	draft: DailyDraft;
	endsAt: string | null;
	from: string | null;
	start: DailyDraft;
	startsAt: string | null;
}): DailyContractBody {
	const kept = from !== null && !objectiveChanged(draft, start);
	return {
		description: draft.description.trim(),
		enabled: draft.enabled,
		endsAt,
		frequency: draft.frequency,
		goal: whole(draft.task?.goal ?? draft.goal) ?? 0,
		hard: draft.hard,
		pay: draft.ownReward
			? {
					battlepassXp: amount(draft.battlepassXp) ?? 0,
					gems: amount(draft.gems) ?? 0,
					xp: amount(draft.xp) ?? 0,
				}
			: null,
		plusOnly: draft.scope === "player" && draft.plusOnly,
		rarity: draft.scope === "player" ? draft.rarity : null,
		...(from === null ? {} : { ruleFrom: from }),
		scope: draft.scope,
		startsAt,
		task: draft.task && !kept ? objectiveOf(draft.task) : null,
		timeLimitHours: whole(draft.timeLimitHours),
	};
}

function goalWords(draft: DailyDraft): string | null {
	if (draft.task) {
		return goalProblem(draft.task, dailyGoalRange);
	}
	const goal = whole(draft.goal);
	if (goal === null || goal < 1) {
		return "Enter a whole number";
	}
	return goal > D.goalMax ? `At most ${formatNumberFull(D.goalMax)}` : null;
}

function timeLimitProblem({ timeLimitHours }: DailyDraft): string | null {
	const hours = whole(timeLimitHours);
	const fits = hours !== null && hours >= 1 && hours <= D.timeLimitHoursMax;
	return timeLimitHours.trim() === "" || fits
		? null
		: `Time limit: 1 to ${D.timeLimitHoursMax} hours, or empty for none.`;
}

function rewardProblem(draft: DailyDraft): string | null {
	if (!draft.ownReward) {
		return null;
	}
	const rows = [
		{ max: D.xpMax, name: "XP", value: amount(draft.xp) },
		{ max: D.gemsMax, name: "gems", value: amount(draft.gems) },
		{
			max: D.battlepassXpMax,
			name: "battle pass XP",
			value: amount(draft.battlepassXp),
		},
	];
	const over = rows.find(({ max, value }) => value === null || value > max);
	if (over) {
		return `Reward: at most ${formatNumberFull(over.max)} ${over.name}.`;
	}
	return amount(draft.xp) || amount(draft.gems)
		? null
		: "Reward: give XP or gems.";
}

/** What blocks saving, in plain words (null: ready). */
export function dailyProblem(
	draft: DailyDraft,
	{ endsAt, startsAt }: { endsAt: string | null; startsAt: string | null }
): string | null {
	const goal = goalWords(draft);
	if (goal) {
		return `Goal: ${goal.toLowerCase()}.`;
	}
	if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) {
		return "The end must be after the start.";
	}
	return timeLimitProblem(draft) ?? rewardProblem(draft);
}
