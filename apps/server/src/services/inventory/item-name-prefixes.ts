// Item names that still start with an old type name (#846). The seven item
// types got new player-facing names, but about 250 catalog items carry the
// old one in their own name ("Battle Call: Trager", "Medic Cry: Classic",
// "Dispenser Theme: ...", "Übercharge Reaction: ..."), so shop cards, the
// backpack and the in-game menus still showed it. The ensure-released-items
// job renames that leading type name to the new one; the rest of the name,
// the stored type and every other field stay. The rename sets `searchName`
// (update queries bypass the validate hook) and moves `updatedAt`, which is
// the shop catalog revision, so the game servers fetch the new names. Each
// item's name before the change goes to `data_migration_backups`. Once no
// name starts with an old type name, a run is a single read that finds
// nothing.
import { itemSearchName, mongoose, StoreItemModel } from "@hype/db";

import { invalidateItemCaches } from "./staff-items/audit";

export const ITEM_NAME_PREFIX_MIGRATION = "item-name-prefixes-846";

/** Old leading type name (lower case) -> the new one. */
const NEW_PREFIX: ReadonlyMap<string, string> = new Map([
	["battle call", "Battle Cry"],
	["chat dye", "Chat Paint"],
	["dispenser theme", "Dispenser Music"],
	["medic cry", "Medic Call"],
	["name dye", "Name Paint"],
	["taunt reaction", "Taunt Music"],
	["ubercharge reaction", "Ubercharge Music"],
	// The legacy shop spelt most of them with the umlaut.
	["übercharge reaction", "Ubercharge Music"],
]);

const OLD_PREFIXES = [...NEW_PREFIX.keys()].join("|");

/** An old type name, then a colon: "Battle Call: X", "battle call:X". */
const OLD_PREFIX = new RegExp(`^(${OLD_PREFIXES})(\\s*:)`, "iu");

/** Mongo form of OLD_PREFIX for the read. */
const OLD_PREFIX_QUERY = `^(${OLD_PREFIXES})\\s*:`;

/** The name with its leading old type name swapped for the new one. */
export function withNewTypePrefix(name: string): string {
	return name.replace(
		OLD_PREFIX,
		(_whole, old: string, colon: string) =>
			`${NEW_PREFIX.get(old.toLowerCase()) ?? old}${colon}`
	);
}

interface NameBackup {
	_id: string;
	at: Date;
	before: { name: string };
	coll: "store_items";
	docId: mongoose.Types.ObjectId;
	migration: string;
}

const backups = () =>
	mongoose.connection.collection<NameBackup>("data_migration_backups");

/** Renames the old leading type names. Returns how many items changed. */
export async function renameOldTypePrefixes(): Promise<number> {
	const rows = await StoreItemModel.find(
		{ name: { $options: "i", $regex: OLD_PREFIX_QUERY } },
		{ name: 1, quality: 1 }
	).lean();
	let changed = 0;
	for (const row of rows) {
		const before = row.name;
		const after = withNewTypePrefix(before);
		if (after === before) {
			continue;
		}
		// The first name it had before the rename; a re-run keeps it.
		// biome-ignore lint/performance/noAwaitInLoops: about 250 rows, once
		await backups().updateOne(
			{ _id: `${ITEM_NAME_PREFIX_MIGRATION}:${row._id.toString()}` },
			{
				$setOnInsert: {
					at: new Date(),
					before: { name: before },
					coll: "store_items",
					docId: row._id,
					migration: ITEM_NAME_PREFIX_MIGRATION,
				},
			},
			{ upsert: true }
		);
		// The name it was read with: a staff edit in between wins.
		const result = await StoreItemModel.updateOne(
			{ _id: row._id, name: before },
			{
				$set: {
					name: after,
					searchName: itemSearchName(row.quality ?? "", after),
				},
			}
		);
		changed += result.modifiedCount;
	}
	if (changed > 0) {
		invalidateItemCaches();
	}
	return changed;
}
