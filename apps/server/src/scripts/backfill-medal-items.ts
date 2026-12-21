/**
 * Medals as items (#769): give every player a copy of each medal they earned
 * before medal items shipped (services/medals/items.ts). After this, the
 * player's own inventory read keeps them in step.
 *   bun apps/server/src/scripts/backfill-medal-items.ts            dry run: counts only
 *   bun apps/server/src/scripts/backfill-medal-items.ts --write    grants the medals
 * Safe to run twice: one grant per player and medal (a unique index), so a
 * second run grants nothing more. Takes nothing away.
 */
import { parseArgs } from "node:util";

import { createDb, mongoose, ProfileModel } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import { syncMedalItems } from "../services/medals/items";

const { values } = parseArgs({
	options: { limit: { type: "string" }, write: { type: "boolean" } },
});
const write = values.write === true;
const limit = values.limit ? Number(values.limit) : Number.POSITIVE_INFINITY;
/** Players synced at once. */
const PARALLEL = 4;
/** Profiles read per page. */
const PAGE = 200;

console.log(
	`backfill-medal-items: target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}`
);
await createDb(ENV, { appName: "hype-backfill-medal-items", autoIndex: false });

const totals = {
	created: 0,
	earned: 0,
	failed: 0,
	granted: 0,
	held: 0,
	players: 0,
	skipped: 0,
};

async function one(userId: mongoose.Types.ObjectId): Promise<void> {
	try {
		const r = await syncMedalItems(userId, {
			dryRun: !write,
			source: "backfill",
		});
		if (!r.player) {
			totals.skipped += 1;
			return;
		}
		totals.players += 1;
		totals.created += r.created;
		totals.earned += r.earned;
		totals.granted += write ? r.granted : r.earned - r.held;
		totals.held += r.held;
	} catch (error) {
		totals.failed += 1;
		console.error(`  failed: user ${String(userId)}`, error);
	}
}

interface Row {
	_id: mongoose.Types.ObjectId;
	userId: mongoose.Types.ObjectId;
}

try {
	let after: mongoose.Types.ObjectId | null = null;
	let seen = 0;
	while (seen < limit) {
		// biome-ignore lint/performance/noAwaitInLoops: keyset pages, one after the other
		const page: Row[] = await ProfileModel.find(
			{
				userId: { $ne: null },
				...(after ? { _id: { $gt: after } } : {}),
			},
			{ userId: 1 }
		)
			.sort({ _id: 1 })
			.limit(PAGE)
			.lean<Row[]>();
		if (page.length === 0) {
			break;
		}
		after = page.at(-1)?._id ?? null;
		const users = page.slice(0, limit - seen).map((row) => row.userId);
		seen += users.length;
		for (let i = 0; i < users.length; i += PARALLEL) {
			// biome-ignore lint/performance/noAwaitInLoops: PARALLEL players at a time keeps the load on the database small
			await Promise.all(users.slice(i, i + PARALLEL).map(one));
		}
		console.log(`  ${seen} profiles done…`);
	}
} finally {
	await mongoose.disconnect();
}

console.log(
	`✓ ${totals.players} players, ${totals.earned} medals earned, ${totals.held} already held, ${totals.granted} ${write ? "granted" : "to grant"}, ${totals.created} medal items made, ${totals.skipped} skipped (no player), ${totals.failed} failed`
);
