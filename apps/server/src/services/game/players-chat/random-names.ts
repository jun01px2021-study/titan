// Random player names for bots (`GET /players/random-names`, routes/game/
// domains/players-chat.ts), from a pool that is picked once an hour.
import { ProfileModel } from "@hype/db";

import { cached, STALE_MS } from "../../stats/cache";
import { stripGameMarkup } from "./util";

const NAME_POOL_SIZE = 500;
/** Picked before the profiles without a name are left out, so a few more. */
const NAME_SAMPLE_SIZE = 600;
const NAME_POOL_MS = 60 * 60_000;

/**
 * The pool, picked once an hour (#1467); the last one is given while the next
 * is picked. `$sample` stands first: only there the database jumps to random
 * profiles, after a `$match` it reads every one of them (#1459).
 */
const namePool = () =>
	cached(
		"game:random-names",
		NAME_POOL_MS,
		async () => {
			const rows = await ProfileModel.aggregate<{ name: string }>([
				{ $sample: { size: NAME_SAMPLE_SIZE } },
				{ $match: { name: { $nin: ["", null] } } },
				{ $limit: NAME_POOL_SIZE },
				{ $project: { _id: 0, name: 1 } },
			]);
			return rows
				.map((r) => stripGameMarkup(r.name, 32))
				.filter((n) => n.length > 0);
		},
		STALE_MS
	);

/** `GET /players/random-names?count=` (legacy `SELECT name FROM user ORDER BY RAND()`, row 213). */
export async function randomNames(count: number): Promise<string[]> {
	const pool = await namePool();
	// A random start in the already shuffled pool: other names on every call.
	const start = Math.floor(Math.random() * pool.length);
	return [...pool.slice(start), ...pool.slice(0, start)].slice(0, count);
}
