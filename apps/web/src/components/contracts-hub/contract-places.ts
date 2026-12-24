// The contracts a player holds at once (#1858): which ones, how many places
// they take and what the page says when all are taken. Pure, so the words and
// the order can be tested without the page.
import { isHeld } from "./hub-board";
import { displayState, endsAtMs, fractionDone } from "./hub-model";
import { takesFromBoard } from "./take-words";
import type { ContractsHub, HubContract } from "./types";

/** A running contract takes a place; a finished one gave it back already. */
const takesPlace = (c: HubContract): boolean =>
	takesFromBoard(c) && c.status === "active";

export const placesTaken = (contracts: readonly HubContract[]): number =>
	contracts.filter(takesPlace).length;

/** What the player holds: ready to claim first, then what runs out first. */
export function yourContracts(
	contracts: readonly HubContract[],
	nowMs: number
): HubContract[] {
	const rank = (c: HubContract): number => {
		const state = displayState(c, nowMs);
		return state === "ready"
			? Number.NEGATIVE_INFINITY
			: (endsAtMs(c, state) ?? Number.MAX_VALUE);
	};
	return contracts
		.filter((c) => isHeld(c, nowMs))
		.map((contract) => ({ contract, rank: rank(contract) }))
		.sort((a, b) => (a.rank === b.rank ? 0 : a.rank - b.rank))
		.map(({ contract }) => contract);
}

/**
 * Said instead of the take button while every place is taken, with the
 * contract that is closest to giving one back, once one has got anywhere.
 * Null while there is room.
 */
export function placesFull(
	hub: Pick<ContractsHub, "contracts" | "places">
): string | null {
	const { max } = hub.places;
	const taken = hub.contracts.filter(takesPlace);
	if (taken.length < max) {
		return null;
	}
	const [first] = taken.sort((a, b) => fractionDone(b) - fractionDone(a));
	if (!first) {
		return null;
	}
	if (taken.length === 1) {
		return `You can hold one contract at a time. Finish or drop ${first.name} to take this one.`;
	}
	const full = `All ${max} of your contract places are taken. Finish or drop one to take this one`;
	return fractionDone(first) > 0
		? `${full}: ${first.name} is closest to done.`
		: `${full}.`;
}
