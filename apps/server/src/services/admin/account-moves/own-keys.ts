// By which ids the rows of an account are looked up, for the counts of a move
// (#246). Most rows hold both the user id and the SteamID64 of their player,
// and often only one of the two has an index. One side of an "or" without an
// index makes the database read the whole collection: 9 million items to count
// the few of one player. When every row should hold the id that has the index,
// the other one is only looked for on the rows that lack it: some older items
// have a SteamID64 and no user id, and the index finds those quickly.
import { mongoose } from "@hype/db";
import type { Schema } from "mongoose";

import {
	type CollectionPlan,
	ownerFilter,
	type Subject,
} from "../../core/account-data/policy";

type Filter = Record<string, unknown>;

const STEAM_ID = "steamId";
/** The ids that name the same player as `steamId` on the same row. */
const USER_IDS = ["userId", "authorId"] as const;

/** Paths a plain lookup finds by index: leading keys, partial indexes not. */
export function lookupKeys(schema: Pick<Schema, "indexes">): Set<string> {
	const out = new Set<string>(["_id"]);
	for (const [keys, options] of schema.indexes()) {
		const [first] = Object.keys(keys);
		const { partialFilterExpression } = (options ?? {}) as {
			partialFilterExpression?: unknown;
		};
		if (first && !partialFilterExpression) {
			out.add(first);
		}
	}
	return out;
}

interface Keys {
	/** Has an index. */
	indexed: Set<string>;
	/** Has an index and is required, so few rows lack it. */
	sure: Set<string>;
}

let cached: Map<string, Keys> | null = null;

/** Built once (the registry is fixed after boot). */
function keysOf(collection: string): Keys {
	if (!cached) {
		cached = new Map();
		for (const name of mongoose.modelNames()) {
			const { collection: rows, schema } = mongoose.model(name);
			const indexed = lookupKeys(schema);
			const sure = new Set(
				[STEAM_ID, ...USER_IDS].filter(
					(path) =>
						indexed.has(path) && schema.path(path)?.options.required === true
				)
			);
			const known = cached.get(rows.collectionName);
			// Two models of one collection: only what holds for the rows of both.
			cached.set(rows.collectionName, {
				indexed: new Set([...indexed, ...(known?.indexed ?? [])]),
				sure: known
					? new Set([...sure].filter((path) => known.sure.has(path)))
					: sure,
			});
		}
	}
	return cached.get(collection) ?? { indexed: new Set(), sure: new Set() };
}

/** The other ids that name the player of `path` on the same row. */
function sameAs(path: string): readonly string[] {
	if (path === STEAM_ID) {
		return USER_IDS;
	}
	return USER_IDS.some((id) => id === path) ? [STEAM_ID] : [];
}

const pathOf = (filter: Filter) => Object.keys(filter)[0] ?? "";

/**
 * The "or" that finds the account's own rows of one collection. After a move,
 * `movedTo` is the player's new SteamID64: a row written meanwhile can hold it
 * next to the user id of the locked account.
 */
export function ownKeys(
	plan: CollectionPlan,
	subject: Subject,
	movedTo: string | null = null
): Filter[] {
	const filter = ownerFilter(plan, subject);
	const or = (filter?.$or as Filter[] | undefined) ?? [];
	const { indexed, sure } = keysOf(plan.collection);
	const asked = new Set(or.map(pathOf));
	return or.map((key) => {
		const path = pathOf(key);
		if (indexed.has(path)) {
			return key;
		}
		const other = sameAs(path).find((id) => asked.has(id) && sure.has(id));
		if (!other) {
			return key;
		}
		// `null` also finds the rows without the field.
		const lacking =
			other === STEAM_ID && movedTo ? { $in: [null, movedTo] } : null;
		return { ...key, [other]: lacking };
	});
}
