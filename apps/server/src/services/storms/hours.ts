// People on all Titan servers together per UTC hour, for the Storm plan
// (#1973): the average of the last 28 days, weekdays and weekends apart.
import type { StormHour } from "@hype/contracts/overcharge-storm";
import { SERVER_STAT_ALL } from "@hype/db";

import { aggregateSamples, DAY_MS } from "../stats/samples";
import { stormHours } from "./plan";

const LOOK_BACK_DAYS = 28;
/** `$dayOfWeek`: 1 is Sunday, 7 is Saturday. */
const WEEKEND = [1, 7];

export interface StormHours {
	weekday: StormHour[];
	weekend: StormHour[];
}

interface HourRow {
	_id: { hour: number; weekend: boolean };
	people: number;
}

export async function readStormHours(now: Date): Promise<StormHours> {
	const rows = await aggregateSamples<HourRow>(
		{
			from: new Date(now.getTime() - LOOK_BACK_DAYS * DAY_MS),
			ip: SERVER_STAT_ALL,
		},
		[
			{
				$group: {
					_id: {
						hour: { $hour: "$date" },
						weekend: { $in: [{ $dayOfWeek: "$date" }, WEEKEND] },
					},
					n: { $sum: "$n" },
					people: { $sum: "$humansPosSum" },
				},
			},
			{ $project: { people: { $divide: ["$people", "$n"] } } },
		]
	);
	const table = (weekend: boolean): StormHour[] => {
		const players = new Array<number>(24).fill(0);
		for (const row of rows) {
			if (row._id.weekend === weekend) {
				players[row._id.hour] = Math.round(row.people * 10) / 10;
			}
		}
		return stormHours(players);
	};
	return { weekday: table(false), weekend: table(true) };
}

/** The table for a UTC day ("YYYY-MM-DD"). */
export function hoursOfDay(hours: StormHours, day: string): StormHour[] {
	const weekday = new Date(`${day}T00:00:00.000Z`).getUTCDay();
	return weekday === 0 || weekday === 6 ? hours.weekend : hours.weekday;
}
