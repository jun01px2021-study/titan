// The title "Record Holder" (#1980): everybody who holds the best time of an MvM
// board has it, for as long as the time stands. One title for any number of
// records, a copy of its own for each player. It goes when the last record of
// the player is beaten or stops counting. The job `mvm-records` runs this; the
// boards are those of the site (../game/presentation-gamemodes/mvm-boards.ts).
import { RECORD_HOLDER_TITLE_KEY } from "@hype/contracts/title-keys";
import { TITLE_TONE_HEX } from "@hype/contracts/titles-catalog";
import { TitleGrantModel } from "@hype/db";

import { logEvent } from "../../lib/request-log";
import {
	holdersOf,
	rankedBoards,
} from "../game/presentation-gamemodes/mvm-boards";
import { ensureGrant, ensureTitleDefinition, revokeGrant } from "./grants";
import { eligibleProfiles } from "./scores";

/** `TitleGrant.source` of its grants; one staff made by hand stays. */
export const RECORD_SOURCE = "mvm-record";

const DEFINITION = {
	color: TITLE_TONE_HEX.gold,
	key: RECORD_HOLDER_TITLE_KEY,
	text: "Record Holder",
};

/** The user ids of everybody with a best time now; banned players have none. */
async function recordHolders(now: Date): Promise<Set<string>> {
	const boards = await rankedBoards();
	const steamIds = new Set([...boards.values()].flatMap(holdersOf));
	const profiles = await eligibleProfiles([...steamIds], "steamId", now);
	return new Set([...profiles.values()].map(({ userId }) => String(userId)));
}

export interface RecordTitleSync {
	titlesFailed: number;
	titlesGiven: number;
	titlesTaken: number;
}

/** Gives the title to who holds a record and takes it from who no longer does. */
export async function syncRecordHolders(
	now = new Date(),
	signal?: AbortSignal
): Promise<RecordTitleSync> {
	await ensureTitleDefinition(DEFINITION);
	const key = RECORD_HOLDER_TITLE_KEY;
	const [holders, grants] = await Promise.all([
		recordHolders(now),
		TitleGrantModel.find(
			{ key, removedAt: { $type: "null" } },
			{ source: 1, userId: 1 }
		).lean<{ source: string; userId: unknown }[]>(),
	]);
	const held = new Set(grants.map(({ userId }) => String(userId)));
	const lost = grants
		.filter(({ source }) => source === RECORD_SOURCE)
		.map(({ userId }) => String(userId))
		.filter((userId) => !holders.has(userId));
	const result = { titlesFailed: 0, titlesGiven: 0, titlesTaken: 0 };
	const change = async (userId: string) => {
		if (!holders.has(userId)) {
			result.titlesTaken += (await revokeGrant({ key, userId })) ? 1 : 0;
			return;
		}
		const { status } = await ensureGrant({
			key,
			source: RECORD_SOURCE,
			userId,
		});
		result.titlesGiven += status === "granted" ? 1 : 0;
	};
	const gained = [...holders].filter((userId) => !held.has(userId));
	for (const userId of [...lost, ...gained]) {
		if (signal?.aborted) {
			break;
		}
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction at a time
			await change(userId);
		} catch (error) {
			// The next run of the job tries again.
			result.titlesFailed += 1;
			logEvent(
				"warn",
				{ action: "titles.record_holder_failed", userId },
				error
			);
		}
	}
	return result;
}
