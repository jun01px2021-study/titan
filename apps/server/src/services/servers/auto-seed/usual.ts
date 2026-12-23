// How many people a server usually has at this hour (#1691): the average of its
// 5-minute samples (server_stats) at the same UTC hour of the last 14 days.
import { ServerStatModel } from "@hype/db";

import { cached } from "../../stats/cache";

const HOUR_MS = 3_600_000;
const DAYS = 14;
const FRESH_MS = 30 * 60_000;

/** People by server address (`host:port`), bots left out. */
async function readUsual(now: Date): Promise<Map<string, number>> {
	const start = new Date(now);
	start.setUTCMinutes(0, 0, 0);
	const rows = await ServerStatModel.aggregate<{ _id: string; people: number }>(
		[
			{
				$match: {
					$or: Array.from({ length: DAYS }, (_, day) => {
						const from = start.getTime() - (day + 1) * 24 * HOUR_MS;
						return {
							date: { $gte: new Date(from), $lt: new Date(from + HOUR_MS) },
						};
					}),
				},
			},
			{
				$group: {
					_id: "$ip",
					people: {
						$avg: { $max: [0, { $subtract: ["$players", "$bots"] }] },
					},
				},
			},
		]
	);
	return new Map(rows.map((r) => [r._id, r.people]));
}

export const usualPlayers = (now: Date): Promise<Map<string, number>> =>
	cached(
		`auto-seed:usual:${now.getUTCHours()}`,
		FRESH_MS,
		() => readUsual(now),
		FRESH_MS
	);
