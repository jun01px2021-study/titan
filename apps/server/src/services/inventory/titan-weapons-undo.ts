// The way back from ./titan-weapons-convert.ts (#1650). Before the change the
// definitions and copies are saved as they are; the undo puts the four fields
// of each definition back and takes only `weapon` off the saved copies. What
// happened since (trades, purchases, new copies) stays.
// Used by scripts/undo-titan-weapons.ts.
import { isDeepStrictEqual } from "node:util";

import {
	BankItemModel,
	InventoryItemModel,
	mongoose,
	StoreItemModel,
} from "@hype/db";

import { disarmCopies } from "./item-gateway-adopt";
import { invalidateItemCaches } from "./staff-items/audit";
import { TITAN_WEAPONS } from "./titan-weapons";

/** A stored row as JSON has it: ids and dates are text. */
type SavedRow = Record<string, unknown> & { _id: string };

export interface SavedTitanWeapon {
	/** Copies a game holds. */
	banked: SavedRow[];
	def: SavedRow;
	/** Copies in players' inventories. */
	held: SavedRow[];
	key: string;
}

/** The definition fields the change sets. */
const FIELDS = ["function", "loadoutSlot", "type", "weaponKey"] as const;

const asJson = <T>(value: unknown) => JSON.parse(JSON.stringify(value)) as T;

const idOf = (row: SavedRow) => new mongoose.Types.ObjectId(row._id);

/** The definition and copies behind one Titan weapon, as stored now. */
async function readWeapon(legacyId: number) {
	const def = await StoreItemModel.findOne({ legacyId }).lean();
	if (!def) {
		return null;
	}
	const of = { itemId: def._id };
	const [held, banked] = await Promise.all([
		InventoryItemModel.find(of).sort({ _id: 1 }).lean(),
		BankItemModel.find(of).sort({ _id: 1 }).lean(),
	]);
	return asJson<Omit<SavedTitanWeapon, "key">>({ banked, def, held });
}

/** Everything the change touches, as it is now. Throws once anything is changed. */
export async function saveTitanWeapons(): Promise<SavedTitanWeapon[]> {
	return await Promise.all(
		TITAN_WEAPONS.map(async ({ key, legacyId, weapon }) => {
			const now = await readWeapon(legacyId);
			if (now?.def.name !== weapon.title) {
				throw new Error(`${weapon.title} is not item ${legacyId}`);
			}
			const rows = [...now.held, ...now.banked];
			if (now.def.weaponKey || rows.some((row) => row.weapon)) {
				throw new Error(`${weapon.title} is changed already`);
			}
			return { ...now, key };
		})
	);
}

/** Without the date that moves with every change of a definition. */
const undated = (row: SavedRow | undefined) => ({ ...row, updatedAt: null });

/** Saved rows against the rows of today, by id. */
function compareRows(saved: readonly SavedRow[], now: readonly SavedRow[]) {
	const byId = new Map(now.map((row) => [row._id, row]));
	const same = saved.filter((row) =>
		isDeepStrictEqual(row, byId.get(row._id))
	).length;
	return { added: now.length - saved.length, same, saved: saved.length };
}

/** How the database differs from what was saved, per weapon. */
export async function compareTitanWeapons(saved: readonly SavedTitanWeapon[]) {
	return await Promise.all(
		saved.map(async ({ banked, def, held }) => {
			const now = await readWeapon(Number(def.legacyId));
			return {
				banked: compareRows(banked, now?.banked ?? []),
				definition: isDeepStrictEqual(undated(def), undated(now?.def)),
				held: compareRows(held, now?.held ?? []),
				name: String(def.name),
			};
		})
	);
}

/** The four fields as they were: set, or taken out where there was none. */
function fieldsBack(def: SavedRow) {
	const set = FIELDS.filter((field) => field in def);
	const unset = FIELDS.filter((field) => !(field in def));
	return {
		...(set.length > 0
			? { $set: Object.fromEntries(set.map((field) => [field, def[field]])) }
			: null),
		...(unset.length > 0
			? { $unset: Object.fromEntries(unset.map((field) => [field, 1])) }
			: null),
	};
}

/** Undoes the change. Writes only with `write`; safe to run again. */
export async function undoTitanWeapons(
	saved: readonly SavedTitanWeapon[],
	write: boolean
) {
	const rows: {
		/** Copies whose weapon goes (or would go). */
		copies: number;
		definition: boolean;
		/** Copies that still have the weapon: they were made after the save. */
		later: number;
		name: string;
	}[] = [];
	for (const { banked, def, held, key } of saved) {
		const itemId = idOf(def);
		const changed = { _id: itemId, weaponKey: key };
		// biome-ignore lint/performance/noAwaitInLoops: one definition at a time keeps a live database quiet
		const definition = await StoreItemModel.exists(changed);
		if (write && definition) {
			// First, so no copy handed out from here on gets the weapon.
			await StoreItemModel.updateOne(changed, fieldsBack(def));
		}
		const copies = await disarmCopies(
			itemId,
			[...held, ...banked].map(idOf),
			write
		);
		const armed = { itemId, "weapon.source": "titan" as const };
		const left = await Promise.all([
			InventoryItemModel.countDocuments(armed),
			BankItemModel.countDocuments(armed),
		]);
		rows.push({
			copies,
			definition: definition !== null,
			later: left[0] + left[1] - (write ? 0 : copies),
			name: String(def.name),
		});
	}
	if (write) {
		invalidateItemCaches();
	}
	return rows;
}
