// A contract task in the hub's shape (goal, progress, staff wording or null,
// and the Titan Law rule the site writes its sentence from). Shared by the
// contracts hub (hub-runs.ts) and the guild contract cards (#1655).

import type { HubTask } from "@hype/contracts/contracts-hub";

import { taskLaw } from "../../game/challenges-contracts/bot-tasks";
import { moduleCodes } from "../../game/challenges-contracts/caps";
import type { TaskRow } from "../../game/challenges-contracts/contract-info";
import { bonusCentsOf } from "../../game/challenges-contracts/steps";
import { moduleDescriptions, ruleOf } from "./hub-parts";

/** What the rules of some tasks need: module codes and their descriptions. */
export interface TaskRules {
	/** Public description by module code. */
	descriptions: Map<string, string>;
	/** Module code by law module id. */
	modules: Map<string, string>;
}

export async function taskRules(tasks: readonly TaskRow[]): Promise<TaskRules> {
	const modules = await moduleCodes(tasks.map((t) => t.lawModuleId));
	const descriptions = await moduleDescriptions([...modules.values()]);
	return { descriptions, modules };
}

export function hubTaskOf(t: TaskRow, rules: TaskRules): HubTask {
	const module = rules.modules.get(String(t.lawModuleId)) ?? "";
	const { filter, text } = taskLaw(t, module);
	const bonusCents = bonusCentsOf(t);
	return {
		...(bonusCents > 0 ? { bonusCents } : {}),
		goal: Math.max(0, Math.floor(t.goal ?? 0)),
		id: String(t._id),
		label: text.trim() ? text : null,
		progress: Math.max(0, Math.floor(t.progress ?? 0)),
		rule: ruleOf(module, filter, rules.descriptions),
	};
}
