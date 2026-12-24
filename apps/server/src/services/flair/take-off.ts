// The write that takes flair off, shared by the player's own unequip
// (./flair.ts) and a look whose last copy left (./lost-look.ts).
import type { FlairKind } from "@hype/contracts/flair-catalog";

/** What is stored next to a kind and goes with it. */
const COMPANIONS: Partial<Record<FlairKind, readonly string[]>> = {
	badge: ["badgeYear"],
	siteTheme: ["siteOwn"],
	theme: ["themeOver", "own"],
};

/** Takes `kinds` off: a medal with its year, a theme with its swaps and design. */
export const takeOffUpdate = (kinds: readonly FlairKind[]) => ({
	$unset: Object.fromEntries(
		kinds
			.flatMap((kind) => [kind, ...(COMPANIONS[kind] ?? [])])
			.map((key) => [`flair.${key}`, 1])
	),
});
