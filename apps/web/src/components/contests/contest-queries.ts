// Where the contest pages read (#404) and the keys their answers wait under.
import { CONTESTS_PATH, type ContestPhase } from "@hype/contracts/art-contests";

export const contestPath = (id: string) => `${CONTESTS_PATH}/${id}`;

/** The contest; everything else of it is below this key. */
export const contestKey = (id: string) => ["contests", id] as const;

/** By phase: the counts and the order change when voting ends. */
export const contestEntriesKey = (id: string, phase: ContestPhase) =>
	["contests", id, "entries", phase] as const;
