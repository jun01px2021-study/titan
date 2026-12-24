import { AFK_SPRITES } from "@hype/contracts/afk-sprites";
import { BACKBLING_NAMES } from "@hype/contracts/backblings";
import { DEATH_RAGDOLL_LOOKS } from "@hype/contracts/death-ragdolls";

const optionsOf = (names: Readonly<Record<string, string>>) =>
	Object.entries(names).map(([value, label]) => ({ label, value }));

/** The function lists of the kinds whose looks are fixed in the game plugin. */
export const LOOK_LISTS = {
	afkSprite: {
		help: "Only pictures the game servers have. A new one needs its files on the servers first.",
		label: "Picture over the head",
		options: optionsOf(AFK_SPRITES),
	},
	backbling: {
		help: "Only models the game plugin has a place on the back for.",
		label: "What is on the back",
		options: optionsOf(BACKBLING_NAMES),
	},
	ragdoll: {
		help: "Only looks the game plugin knows. Random shows another one for every body.",
		label: "Look of the body",
		options: optionsOf(DEATH_RAGDOLL_LOOKS),
	},
} as const;
