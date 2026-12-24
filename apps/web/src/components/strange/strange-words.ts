// The words of the two Strange tools (#1358) in their card and their window.
import { nextStrangeRank, strangeKills } from "@hype/contracts/strange";
import type { StrangeToolKind } from "@hype/contracts/strange-tools";

export const STRANGE_WORDS: Readonly<
	Record<
		StrangeToolKind,
		{ button: string; busy: string; card: string; empty: string; name: string }
	>
> = {
	strangifier: {
		busy: "Working\u2026",
		button: "Make it Strange",
		card: "Pick an item you can equip. It counts your kills from then on.",
		empty: "You have no item that can become Strange.",
		name: "Makes one item Strange",
	},
	transfer: {
		busy: "Moving\u2026",
		button: "Move the kills",
		card: "Pick a Strange item, then another Strange copy of the same item.",
		empty: "You have no Strange item with kills to move.",
		name: "Moves one kill count",
	},
};

/** "266 more to Rage-Inducing.", or "" at the last rank. */
export function toNextRank(kills: number): string {
	const next = nextStrangeRank(kills);
	return next ? `${strangeKills(next.from - kills)} more to ${next.name}.` : "";
}
