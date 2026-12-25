// What the parts of the arcade page's live status share (overview.ts).
import { log } from "evlog";

import { cached } from "../stats/cache";

/** The numbers that are the same for everybody are read this often at most. */
const SHARED_MS = 4000;

export interface OverviewViewer {
	id: string;
	/** Games of chance stay hidden from a player under 18. */
	minor: boolean;
	steamId: string;
}

/** Numbers that are the same for every viewer. Never for a player's own. */
export const shared = <T>(name: string, read: () => Promise<T>): Promise<T> =>
	cached(`arcade:overview:${name}`, SHARED_MS, read);

/** One game's part; null when it cannot be read, so the others still show. */
export async function part<T>(
	game: string,
	read: () => Promise<T>
): Promise<T | null> {
	try {
		return await read();
	} catch (error) {
		log.error({
			action: "arcade.overview",
			error: error instanceof Error ? error.message : String(error),
			game,
			message: "A card on the arcade page has no live status",
		});
		return null;
	}
}

/** The earliest of some dates as an ISO string, null without one. */
export function soonest(
	dates: readonly (Date | null | undefined)[]
): string | null {
	const times = dates.flatMap((date) => (date ? [date.getTime()] : []));
	return times.length > 0 ? new Date(Math.min(...times)).toISOString() : null;
}
