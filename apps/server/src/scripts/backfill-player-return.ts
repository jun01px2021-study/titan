/**
 * Counts the days from 13 Dec 2026 on for the admin page Retention
 * (services/player-return/days.ts, titantf/titan#2091). Prints totals only.
 *   bun apps/server/src/scripts/backfill-player-return.ts            dry run: the totals of each day
 *   bun apps/server/src/scripts/backfill-player-return.ts --write    saves them
 *   ... --from 2026-12-13 --to 2026-12-20                            only these days
 * Safe to run twice: a count replaces the older one of its day. A day whose
 * play time is already being deleted is left as it was saved.
 */
import { parseArgs } from "node:util";

import {
	dayAfter,
	PLAYER_RETURN_SINCE,
	PLAYER_SEGMENTS,
} from "@hype/contracts/player-return";
import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import {
	type CountedDay,
	canCount,
	countDay,
	lastDay,
	saveDay,
} from "../services/player-return/days";

const { values } = parseArgs({
	options: {
		from: { type: "string" },
		to: { type: "string" },
		write: { type: "boolean" },
	},
});
const write = values.write === true;
const FIELDS = [
	"connected",
	"gotIn",
	"played10",
	"back1",
	"back3",
	"back7",
] as const;

const lineOf = (counted: CountedDay, segment: string) => {
	const rows = counted.rows.filter((row) => row.segment === segment);
	const totals = FIELDS.map(
		(field) => `${field} ${rows.reduce((sum, row) => sum + row[field], 0)}`
	);
	return `  ${counted.day} ${segment}: ${totals.join(", ")}`;
};

console.log(
	`backfill-player-return: target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}`
);
await createDb(ENV, {
	appName: "hype-backfill-player-return",
	autoIndex: false,
});

try {
	const now = new Date();
	const to = values.to ?? lastDay(now);
	for (
		let day = values.from ?? PLAYER_RETURN_SINCE;
		day <= to;
		day = dayAfter(day, 1)
	) {
		if (!canCount(day, now)) {
			console.log(`  ${day}: left as it is, not everything is on record`);
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: one day at a time, so the live database is not loaded
		const counted = await countDay(day, now);
		if (write) {
			await saveDay(counted);
		}
		for (const segment of PLAYER_SEGMENTS) {
			console.log(lineOf(counted, segment));
		}
		console.log(`  ${day} referrals: ${JSON.stringify(counted.referrals)}`);
	}
} finally {
	await mongoose.disconnect();
}
