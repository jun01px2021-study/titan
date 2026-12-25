// The marks beside a server's name that name players: who sponsors it (#956)
// and who boosts it (#429). Read for the full server list and the server page
// alone.
import type { ServerBoostMark } from "@hype/contracts/server-boosts-rules";
import type { mongoose } from "@hype/db";

import { listedServerBoosts } from "./boosts/read";
import { type ListedSponsor, listedServerSponsors } from "./sponsored/listed";

type ObjectId = mongoose.Types.ObjectId;

/** Null: nobody. Absent: this read does not say. */
export interface ServerMarks {
	boost?: ServerBoostMark | null;
	sponsor?: ListedSponsor | null;
}

export async function listedServerMarks(
	serverIds: readonly ObjectId[],
	now: number
): Promise<(serverId: ObjectId) => ServerMarks> {
	const [boosts, sponsors] = await Promise.all([
		listedServerBoosts(serverIds, new Date(now)),
		listedServerSponsors(serverIds, now),
	]);
	return (serverId) => ({
		boost: boosts.get(String(serverId)) ?? null,
		sponsor: sponsors.get(String(serverId)) ?? null,
	});
}
