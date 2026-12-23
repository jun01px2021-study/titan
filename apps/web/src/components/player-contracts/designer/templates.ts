// Starter templates of the Contract Designer (#1003, #1148): ready drafts the
// author changes as they like. The designer's template picker and the event
// form both read this list. Every draft passes the designer's own checks and
// the API's schema as it is (templates.test.ts).
import type { PlayerContractOptions } from "@hype/contracts/player-contracts";

import { type Draft, EMPTY_DRAFT, newTask, type TaskDraft } from "./draft";

export interface ContractTemplate {
	description: string;
	draft: Draft;
	id: string;
	name: string;
}

const task = (
	code: TaskDraft["code"],
	goal: number,
	targets: Partial<Omit<TaskDraft, "code" | "goal">> = {}
): TaskDraft => ({ ...newTask(code), ...targets, goal: String(goal) });

const template = (
	id: string,
	name: string,
	description: string,
	tasks: TaskDraft[]
): ContractTemplate => ({
	description,
	draft: { ...EMPTY_DRAFT, description, name, tasks },
	id,
	name,
});

export const CONTRACT_TEMPLATES: readonly ContractTemplate[] = [
	template(
		"frag-night",
		"Frag Night",
		"Get kills with any class and any weapon, on any map.",
		[task("kill", 50)]
	),
	template(
		"every-role",
		"Every Role",
		"Play offense, defense and support, with kills in each.",
		[
			task("kill", 20, { classes: ["scout", "soldier", "pyro"] }),
			task("kill", 20, { classes: ["demoman", "heavy", "engineer"] }),
			task("kill", 20, { classes: ["medic", "sniper", "spy"] }),
		]
	),
	template(
		"rocket-practice",
		"Rocket Practice",
		"Soldiers only: rocket kills, and some of them in the air.",
		[
			task("kill", 30, {
				classes: ["soldier"],
				weaponGroups: ["rocket_launchers"],
			}),
			task("kill_airborne", 10, { classes: ["soldier"] }),
		]
	),
	template(
		"sharpshooter",
		"Sharpshooter",
		"Snipers only: land headshots with any sniper rifle.",
		[
			task("kill", 25, {
				classes: ["sniper"],
				killTypes: ["headshot"],
				weaponGroups: ["sniper_rifles"],
			}),
		]
	),
	template(
		"inside-job",
		"Inside Job",
		"Spies only: backstab the enemy and sap what they build.",
		[
			task("kill", 20, { classes: ["spy"], killTypes: ["backstab"] }),
			task("sap_building", 10, { classes: ["spy"] }),
		]
	),
	template(
		"field-medic",
		"Field Medic",
		"Medics only: keep the team healed and use your charges.",
		[
			task("heal", 10_000, { classes: ["medic"] }),
			task("deploy_ubercharge", 10, { classes: ["medic"] }),
		]
	),
	template(
		"melee-only",
		"Melee Only",
		"Put the guns away and get kills with any melee weapon.",
		[task("kill", 15, { weaponGroups: ["melee"] })]
	),
	template(
		"untouchable",
		"Untouchable",
		"Get kill after kill without dying, with any class.",
		[task("kill", 5, { pace: { count: "5", within: "life" } })]
	),
	template(
		"warm-up",
		"Warm-Up",
		"Get going, then go on a spree before the clock runs out. A crit spree is the bonus.",
		[
			task("kill", 25),
			task("kill", 2, {
				after: true,
				pace: { count: "5", during: "life", within: "s60" },
			}),
			task("kill_crit", 2, {
				bonus: true,
				pace: { count: "5", within: "life" },
			}),
		]
	),
	template(
		"payload-run",
		"Payload Run",
		"Win fights and take checkpoints on any Payload map.",
		[
			task("kill", 40, { mapTypes: ["pl"] }),
			task("capture_point", 10, { mapTypes: ["pl"] }),
		]
	),
	template(
		"tank-busters",
		"Tank Busters",
		"Mann vs. Machine: damage tanks and bring teammates back.",
		[
			task("damage_tank", 50_000, { mapTypes: ["mvm"] }),
			task("revive_player", 10, { mapTypes: ["mvm"] }),
		]
	),
];

/** The templates whose every objective is open for workshop contracts now. */
export const openTemplates = (
	modules: PlayerContractOptions["modules"]
): ContractTemplate[] => {
	const open = new Set(modules.map((m) => m.code));
	return CONTRACT_TEMPLATES.filter((t) =>
		t.draft.tasks.every(({ code }) => open.has(code))
	);
};
