// The objective of a daily contract between its two forms (#1699): what staff
// pick in the editor (a task of the contract designer) and the law module with
// its filter that the game counts.
import { isDeepStrictEqual } from "node:util";

import {
	type DailyTask,
	dailyTaskSchema,
} from "@hype/contracts/daily-contracts";
import { GAME_MODES } from "@hype/contracts/game-modes";
import { LawFilterSchema } from "@hype/game-contract";

import { taskFilter } from "../player-contracts/law";

const MODE_NAMES = new Map(
	GAME_MODES.map((m) => [m.name.toLowerCase(), m.name])
);

/** The designer's task for a stored rule; null when its pickers cannot say it. */
export function taskOfRule(code: string, filter: unknown): DailyTask | null {
	const parsed = LawFilterSchema.safeParse(filter ?? {});
	if (!parsed.success) {
		return null;
	}
	const { gamemodes, maps, self } = parsed.data;
	const task = dailyTaskSchema.safeParse({
		classes: self?.classes ?? [],
		code,
		gamemodes: (gamemodes?.any ?? []).map((g) => MODE_NAMES.get(g) ?? g),
		maps: (maps?.any ?? []).map((m) => m.pattern),
		teams: self?.teams ?? [],
	});
	if (!task.success) {
		return null;
	}
	// Anything the pickers would lose shows as another filter.
	const same = isDeepStrictEqual(
		taskFilter({ ...task.data, goal: 1 }),
		LawFilterSchema.parse({ ...parsed.data, v: 1 })
	);
	return same ? task.data : null;
}

/** The task a contract was made with, or the one its stored rule says. */
export function storedTask(
	code: string,
	quest: { filter?: unknown; task?: unknown }
): DailyTask | null {
	const saved = dailyTaskSchema.nullish().safeParse(quest.task);
	return (saved.success && saved.data) || taskOfRule(code, quest.filter);
}
