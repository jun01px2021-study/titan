// Whether a mission needs Rafmod (#919, #1618): it follows what the mission
// uses, so nobody has to know. This reads the whole catalog: only the editor
// and what loads after it may import it.

import type { Mission } from "@hype/contracts/mvm/mission";
import { usesNonStockKeys } from "@hype/contracts/mvm/mission-checks";
import { type RafmodUse, rafmodUses } from "@hype/contracts/mvm/rafmod-use";

/** The editor never changes a mission in place, so each is read once. */
const READ = new WeakMap<Mission, readonly RafmodUse[]>();

/** Every Rafmod-only use in the mission. */
export function usesOf(mission: Mission): readonly RafmodUse[] {
	const known = READ.get(mission);
	if (known) {
		return known;
	}
	const uses = rafmodUses(mission);
	READ.set(mission, uses);
	return uses;
}

/** A mission that uses something of Rafmod's, marked as needing it. */
export const withNeededRafmod = (mission: Mission): Mission =>
	mission.needsRafmod || usesOf(mission).length === 0
		? mission
		: { ...mission, needsRafmod: true };

/**
 * An edited mission: marked with its first Rafmod option, unmarked with its
 * last. One that came marked for something we do not know keeps its mark.
 */
export function withRafmodNeed(before: Mission, after: Mission): Mission {
	if (!after.needsRafmod || usesOf(after).length > 0) {
		return withNeededRafmod(after);
	}
	return usesOf(before).length > 0 && !usesNonStockKeys(after)
		? { ...after, needsRafmod: false }
		: after;
}

export interface RafmodOption {
	/** Where it stands: "Wave 2, Spawn 1", each place once. */
	places: readonly string[];
	use: RafmodUse;
}

/** The options behind the uses, each once, with its places. */
export function rafmodOptions(uses: readonly RafmodUse[]): RafmodOption[] {
	const options = new Map<string, { places: string[]; use: RafmodUse }>();
	for (const use of uses) {
		const id = `${use.kind}:${use.name.toLowerCase()}`;
		const option = options.get(id);
		if (!option) {
			options.set(id, { places: [use.place], use });
		} else if (!option.places.includes(use.place)) {
			option.places.push(use.place);
		}
	}
	return [...options.values()];
}
