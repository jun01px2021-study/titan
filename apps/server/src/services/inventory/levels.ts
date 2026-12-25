// Item levels (TF2 style): an item definition carries a level range
// (StoreItem.minLevel..maxLevel) and every copy gets its own level, rolled
// once by the server when the copy is granted. Clients never send a level.
import {
	type ItemLevelRange,
	itemLevelRange,
	typeHasLevel,
} from "@hype/contracts/item-schema";
import { InventoryItemModel, StoreItemModel } from "@hype/db";
import { randomInt } from "@hype/db/lib/fair";

import type { ClientSession, Id } from "./items";

export interface LevelDef {
	/** What it does: a new Time Capsule is sealed (#935, ./time-capsule.ts). */
	function?: string | null;
	maxLevel?: number | null;
	minLevel?: number | null;
	/** Set on a title the site hands out (#945); only levelDefsOf reads it. */
	titleKey?: string | null;
	/** Its stored type: a site look has no level (#1781). */
	type?: string | null;
	/** Which custom weapon it is (./titan-weapons.ts); only levelDefsOf reads it. */
	weaponKey?: string | null;
}

/** One level in the range (crypto RNG, both ends included). */
export function rollLevelIn(
	range: ItemLevelRange,
	rng: (min: number, maxExclusive: number) => number = randomInt
): number {
	return range.min === range.max ? range.min : rng(range.min, range.max + 1);
}

/** A level for one new copy of `def`, or undefined when it has no level. */
export function rollItemLevel(
	def: LevelDef | null | undefined,
	rng?: (min: number, maxExclusive: number) => number
): number | undefined {
	const range = def ? itemLevelRange(def) : null;
	return range ? rollLevelIn(range, rng) : undefined;
}

/** The level range of a definition by id (one indexed read). */
export async function levelDefOf(
	itemId: Id,
	session?: ClientSession
): Promise<LevelDef | null> {
	return await StoreItemModel.findById(
		itemId,
		{ maxLevel: 1, minLevel: 1, type: 1 },
		{ session }
	).lean<LevelDef>();
}

/** The level ranges of several definitions by id, keyed by the id string (one read). */
export async function levelDefsOf(
	itemIds: readonly Id[],
	session?: ClientSession
): Promise<Map<string, LevelDef>> {
	const ids = [...new Set(itemIds.map(String))];
	const defs = await StoreItemModel.find(
		{ _id: { $in: ids } },
		{
			function: 1,
			maxLevel: 1,
			minLevel: 1,
			titleKey: 1,
			type: 1,
			weaponKey: 1,
		},
		{ session }
	).lean<(LevelDef & { _id: unknown })[]>();
	return new Map(defs.map((def) => [String(def._id), def]));
}

/**
 * A level for each carried copy that has none (copies granted before item
 * levels, #851): one server roll from its definition's range when the copy
 * comes back into an inventory. Undefined where the copy keeps its own level
 * or its definition has no level. One read, and only when a copy needs it.
 */
export async function missingLevels(
	copies: readonly { itemId: Id; level?: unknown }[],
	session?: ClientSession
): Promise<(number | undefined)[]> {
	const needs = copies.map((c) => keptLevel(c.level) === undefined);
	if (!needs.includes(true)) {
		return copies.map(() => undefined);
	}
	const defs = await levelDefsOf(
		copies.filter((_, i) => needs[i]).map((c) => c.itemId),
		session
	);
	return copies.map((c, i) =>
		needs[i] ? rollItemLevel(defs.get(String(c.itemId))) : undefined
	);
}

/** A valid stored level (1..100), or undefined. Guards carried values. */
export function keptLevel(level: unknown): number | undefined {
	return typeof level === "number" &&
		Number.isInteger(level) &&
		level >= 1 &&
		level <= 100
		? level
		: undefined;
}

/**
 * The level a copy of this type shows, or null. Site looks granted before
 * #1781 still have one stored, which is not shown.
 */
export const shownLevel = (
	level: unknown,
	type: string | null | undefined
): number | null => (typeHasLevel(type) ? (keptLevel(level) ?? null) : null);

/**
 * The stored level of each copy, keyed by its row id (one read). Copies
 * without a level are left out. For results that show what was just
 * granted (a chest opening, a shop purchase, #852).
 */
export async function copyLevelsOf(
	rowIds: readonly Id[],
	session?: ClientSession
): Promise<Map<string, number>> {
	const levels = new Map<string, number>();
	if (rowIds.length === 0) {
		return levels;
	}
	const rows = await InventoryItemModel.find(
		{ _id: { $in: [...rowIds] } },
		{ level: 1 },
		{ session }
	).lean<{ _id: unknown; level?: unknown }[]>();
	for (const row of rows) {
		const level = keptLevel(row.level);
		if (level !== undefined) {
			levels.set(String(row._id), level);
		}
	}
	return levels;
}
