import type { ChemistrySetView } from "@hype/contracts/chemistry";
import { CHEMISTRY_RULES } from "@hype/contracts/chemistry-rules";
import { plainText } from "@hype/contracts/colour-codes";

const BLOCK_TEXT: Record<NonNullable<ChemistrySetView["blocked"]>, string> = {
	ALREADY_ACTIVE: "This set is already on your bench.",
	TOO_MANY_ACTIVE: `Your bench is full (${CHEMISTRY_RULES.maxActive} sets).`,
};

/** What an unopened set takes and gives, or why it cannot be started now. */
export const setNote = (
	set: Pick<ChemistrySetView, "blocked" | "copiesNeeded" | "rarity"> & {
		target: { name: string };
	}
): string =>
	set.blocked
		? BLOCK_TEXT[set.blocked]
		: `Takes ${set.copiesNeeded} copies, gives one ${set.rarity} ${plainText(set.target.name)}.`;
