// One-time fix (#821): copies of a usable item (a consumable, chest, gift
// card or anything else a use path accepts) that carry a collectable tier
// (Titanium, Holy, Divine, Grand, crafted Sacred). Since fe04c0bf such copies
// can be kept and traded but never used, and nothing new of that kind is made;
// the ones made before (staff Titanium grants, early Chemistry crafts) become
// the plain item they were made from:
// - each bad definition is matched to its base: its parent, else the one
//   live non-collectable definition of the same name, type and function;
// - inventory rows, held (bank) rows, open market listings (and what an
//   item-for-item listing asks for) and loadout slots that point at the bad
//   definition point at the base instead (same row, same owner, serial,
//   level and origin; only `itemId` changes);
// - the bad definition is retired (out of every picker; nothing new of it).
// A definition without a clear base is only reported, never guessed.
// Open buy orders for a bad definition, and Chemistry Sets that name a
// usable item, are reported only.
//
// Every document is saved to `data_migration_backups` before it is changed
// (the first saved copy is the original), and `revertCollectableFix` puts
// each one back. A re-run changes nothing: fixed definitions have no copies
// left. The item history is append-only, so the past entries of a copy keep
// the definition it had then.
import {
	BankItemModel,
	ChemistryRecipeModel,
	ChemistrySetProgressModel,
	InventoryItemModel,
	LoadoutSlotModel,
	MarketBuyOrderModel,
	MarketListingModel,
	mongoose,
	StoreItemModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import {
	collectableClauses,
	isCollectableTier,
	usableClauses,
} from "./collectables";

type ObjectId = mongoose.Types.ObjectId;

export const COLLECTABLE_FIX_ID = "collectable-usable-821";

type BackupColl = "bank" | "definition" | "inventory" | "listing" | "loadout";

interface Backup {
	_id: string;
	before: Record<string, unknown>;
	coll: BackupColl;
	docId: ObjectId;
	migration: string;
}

const backups = () =>
	mongoose.connection.collection<Backup>("data_migration_backups");

interface DefLean {
	_id: ObjectId;
	function?: string | null;
	name: string;
	parentId?: ObjectId | null;
	quality?: string | null;
	retiredAt?: Date | null;
	type?: string | null;
}

const DEF_FIELDS = {
	function: 1,
	name: 1,
	parentId: 1,
	quality: 1,
	retiredAt: 1,
	type: 1,
};

export type BaseProblem = "ambiguous-base" | "no-base";

export interface CollectableFixRow {
	bankRows: number;
	baseId: string | null;
	baseName: string | null;
	baseQuality: string | null;
	/** Open buy orders for the bad definition (reported only). */
	buyOrders: number;
	function: string;
	id: string;
	inventoryQty: number;
	inventoryRows: number;
	listings: number;
	loadoutSlots: number;
	name: string;
	owners: number;
	problem: BaseProblem | null;
	quality: string;
	retired: boolean;
	type: string;
}

export interface CollectableFixReport {
	chemistry: {
		/** Runs on the bench whose target is usable (they craft the plain item). */
		activeRuns: number;
		/** Set definitions that name a usable item (they can no longer be opened). */
		recipes: number;
		/** Unopened copies of those sets in inventories. */
		unopenedSets: number;
	};
	rows: CollectableFixRow[];
	totals: {
		/** Bad definitions (collectable tier on a usable item). */
		defs: number;
		defsWithCopies: number;
		/** Copies (inventory + held) that would move / moved to the base. */
		fixableCopies: number;
		/** Copies left as they are: no clear base. */
		unfixableCopies: number;
		owners: number;
	};
	written?: {
		bank: number;
		definitions: number;
		inventory: number;
		listings: number;
		loadout: number;
	};
}

/** Definitions with a collectable tier on a usable item. */
function badDefinitions(): Promise<DefLean[]> {
	return StoreItemModel.find(
		{ $and: [{ $or: collectableClauses() }, { $or: usableClauses() }] },
		DEF_FIELDS
	)
		.sort({ _id: 1 })
		.lean<DefLean[]>();
}

/** The base a bad definition goes back to, or why there is none. */
export async function baseOf(
	def: DefLean
): Promise<{ base: DefLean | null; problem: BaseProblem | null }> {
	if (def.parentId) {
		const parent = await StoreItemModel.findById(
			def.parentId,
			DEF_FIELDS
		).lean<DefLean>();
		return parent && !isCollectableTier(parent)
			? { base: parent, problem: null }
			: { base: null, problem: "no-base" };
	}
	const same = await StoreItemModel.find(
		{
			$nor: collectableClauses(),
			_id: { $ne: def._id },
			function: def.function ?? "",
			name: def.name,
			type: def.type ?? "Miscellaneous",
		},
		DEF_FIELDS
	).lean<DefLean[]>();
	const live = same.filter((d) => !d.retiredAt);
	const pool = live.length > 0 ? live : same;
	const roots = pool.filter((d) => !d.parentId);
	const pick = roots.length > 0 ? roots : pool;
	if (pick.length === 1) {
		return { base: pick[0] as DefLean, problem: null };
	}
	return {
		base: null,
		problem: pick.length > 1 ? "ambiguous-base" : "no-base",
	};
}

const listingFilter = (itemId: ObjectId) => ({
	$or: [{ itemId }, { "wants.itemId": itemId }],
	status: "active" as const,
});

async function countsOf(itemId: ObjectId) {
	const [inv] = await InventoryItemModel.aggregate<{
		owners: ObjectId[];
		qty: number;
		rows: number;
	}>([
		{ $match: { itemId } },
		{
			$group: {
				_id: null,
				owners: { $addToSet: "$userId" },
				qty: { $sum: { $ifNull: ["$quantity", 1] } },
				rows: { $sum: 1 },
			},
		},
	]);
	const bankOwners = await BankItemModel.distinct("userId", { itemId });
	const [bankRows, listings, loadoutSlots, buyOrders] = await Promise.all([
		BankItemModel.countDocuments({ itemId }),
		MarketListingModel.countDocuments(listingFilter(itemId)),
		LoadoutSlotModel.countDocuments({ itemId }),
		MarketBuyOrderModel.countDocuments({ itemId, status: "open" }),
	]);
	return {
		bankRows,
		buyOrders,
		inventoryQty: inv?.qty ?? 0,
		inventoryRows: inv?.rows ?? 0,
		listings,
		loadoutSlots,
		owners: [...(inv?.owners ?? []), ...bankOwners].map(String),
	};
}

async function chemistryReport(): Promise<CollectableFixReport["chemistry"]> {
	const recipes = await ChemistryRecipeModel.find(
		{},
		{ setItemId: 1, targetItemId: 1 }
	).lean<{ setItemId: ObjectId; targetItemId: ObjectId }[]>();
	const usable = new Set(
		(
			await StoreItemModel.find(
				{
					$or: usableClauses(),
					_id: { $in: recipes.map((r) => r.targetItemId) },
				},
				{ _id: 1 }
			).lean<{ _id: ObjectId }[]>()
		).map((d) => String(d._id))
	);
	const bad = recipes.filter((r) => usable.has(String(r.targetItemId)));
	const [unopenedSets, activeRuns] = await Promise.all([
		InventoryItemModel.countDocuments({
			itemId: { $in: bad.map((r) => r.setItemId) },
		}),
		ChemistrySetProgressModel.countDocuments({
			status: "active",
			targetItemId: { $in: bad.map((r) => r.targetItemId) },
		}),
	]);
	return { activeRuns, recipes: bad.length, unopenedSets };
}

async function saveBackups(docs: Omit<Backup, "_id" | "migration">[]) {
	if (docs.length === 0) {
		return;
	}
	await backups()
		.insertMany(
			docs.map((doc) => ({
				...doc,
				_id: `${COLLECTABLE_FIX_ID}:${doc.coll}:${String(doc.docId)}`,
				migration: COLLECTABLE_FIX_ID,
			})),
			{ ordered: false }
		)
		.catch((error: unknown) => {
			// Saved by an earlier, interrupted run: the first copy is the original.
			if (!isDuplicateKeyError(error)) {
				throw error;
			}
		});
}

/** Move one bad definition's copies, listings and slots onto its base. */
async function fixOne(bad: DefLean, base: DefLean) {
	const held = { itemId: bad._id };
	const [invRows, bankRows, listings, slots] = await Promise.all([
		InventoryItemModel.find(held, { _id: 1 }).lean<{ _id: ObjectId }[]>(),
		BankItemModel.find(held, { _id: 1 }).lean<{ _id: ObjectId }[]>(),
		MarketListingModel.find(listingFilter(bad._id), {
			itemId: 1,
			wants: 1,
		}).lean<{ _id: ObjectId; itemId: ObjectId; wants?: unknown }[]>(),
		LoadoutSlotModel.find({ itemId: bad._id }, { itemId: 1 }).lean<
			{ _id: ObjectId; itemId: ObjectId }[]
		>(),
	]);
	const invIds = invRows.map((d) => d._id);
	const bankIds = bankRows.map((d) => d._id);
	await saveBackups([
		...invIds.map((docId) => ({
			before: { itemId: bad._id },
			coll: "inventory" as const,
			docId,
		})),
		...bankIds.map((docId) => ({
			before: { itemId: bad._id },
			coll: "bank" as const,
			docId,
		})),
		...listings.map((l) => ({
			before: { itemId: l.itemId, wants: l.wants ?? null },
			coll: "listing" as const,
			docId: l._id,
		})),
		...slots.map((s) => ({
			before: { itemId: s.itemId },
			coll: "loadout" as const,
			docId: s._id,
		})),
		{
			before: { retiredAt: bad.retiredAt ?? null },
			coll: "definition" as const,
			docId: bad._id,
		},
	]);
	return withTransaction(async (session) => {
		const to = { $set: { itemId: base._id } };
		const inventory = await InventoryItemModel.updateMany(
			{ _id: { $in: invIds }, itemId: bad._id },
			to,
			{ session }
		);
		const bank = await BankItemModel.updateMany(
			{ _id: { $in: bankIds }, itemId: bad._id },
			to,
			{ session }
		);
		const ids = listings.map((l) => l._id);
		const sold = await MarketListingModel.updateMany(
			{ _id: { $in: ids }, itemId: bad._id, status: "active" },
			to,
			{ session }
		);
		const asked = await MarketListingModel.updateMany(
			{ _id: { $in: ids }, status: "active", "wants.itemId": bad._id },
			{ $set: { "wants.$[w].itemId": base._id } },
			{ arrayFilters: [{ "w.itemId": bad._id }], session }
		);
		const loadout = await LoadoutSlotModel.updateMany(
			{ _id: { $in: slots.map((s) => s._id) }, itemId: bad._id },
			to,
			{ session }
		);
		const retired = bad.retiredAt
			? 0
			: (
					await StoreItemModel.updateOne(
						{ _id: bad._id, retiredAt: null },
						{ $set: { retiredAt: new Date() } },
						{ session }
					)
				).modifiedCount;
		return {
			bank: bank.modifiedCount,
			definitions: retired,
			inventory: inventory.modifiedCount,
			listings: sold.modifiedCount + asked.modifiedCount,
			loadout: loadout.modifiedCount,
		};
	});
}

/**
 * The plan (dry run), or with `apply` the fix. Safe to run twice.
 */
export async function fixCollectableUsable(
	apply: boolean
): Promise<CollectableFixReport> {
	const defs = await badDefinitions();
	const rows: CollectableFixRow[] = [];
	const owners = new Set<string>();
	const written = {
		bank: 0,
		definitions: 0,
		inventory: 0,
		listings: 0,
		loadout: 0,
	};
	let fixableCopies = 0;
	let unfixableCopies = 0;
	for (const def of defs) {
		// biome-ignore lint/performance/noAwaitInLoops: one definition at a time keeps the load on the live database low
		const [{ base, problem }, counts] = await Promise.all([
			baseOf(def),
			countsOf(def._id),
		]);
		const copies = counts.inventoryQty + counts.bankRows;
		for (const owner of counts.owners) {
			owners.add(owner);
		}
		if (base) {
			fixableCopies += copies;
		} else {
			unfixableCopies += copies;
		}
		rows.push({
			bankRows: counts.bankRows,
			baseId: base ? String(base._id) : null,
			baseName: base?.name ?? null,
			baseQuality: base?.quality ?? null,
			buyOrders: counts.buyOrders,
			function: def.function ?? "",
			id: String(def._id),
			inventoryQty: counts.inventoryQty,
			inventoryRows: counts.inventoryRows,
			listings: counts.listings,
			loadoutSlots: counts.loadoutSlots,
			name: def.name,
			owners: counts.owners.length,
			problem,
			quality: def.quality ?? "",
			retired: Boolean(def.retiredAt),
			type: def.type ?? "",
		});
		if (apply && base) {
			const done = await fixOne(def, base);
			for (const key of Object.keys(written) as (keyof typeof written)[]) {
				written[key] += done[key];
			}
		}
	}
	return {
		chemistry: await chemistryReport(),
		rows,
		totals: {
			defs: defs.length,
			defsWithCopies: rows.filter((r) => r.inventoryRows + r.bankRows > 0)
				.length,
			fixableCopies,
			owners: owners.size,
			unfixableCopies,
		},
		...(apply ? { written } : {}),
	};
}

const MODELS: Record<
	BackupColl,
	| typeof BankItemModel
	| typeof InventoryItemModel
	| typeof LoadoutSlotModel
	| typeof MarketListingModel
	| typeof StoreItemModel
> = {
	bank: BankItemModel,
	definition: StoreItemModel,
	inventory: InventoryItemModel,
	listing: MarketListingModel,
	loadout: LoadoutSlotModel,
};

/** Put every saved document back as it was before the fix. */
export async function revertCollectableFix(): Promise<number> {
	let restored = 0;
	const saved = await backups()
		.find({ migration: COLLECTABLE_FIX_ID })
		.toArray();
	for (const backup of saved) {
		const set: Record<string, unknown> = {};
		const unset: Record<string, ""> = {};
		for (const [field, value] of Object.entries(backup.before)) {
			if (value === null) {
				unset[field] = "";
			} else {
				set[field] = value;
			}
		}
		const model = MODELS[backup.coll] as typeof StoreItemModel;
		// biome-ignore lint/performance/noAwaitInLoops: restores run in order, so a failure leaves a clear stopping point
		const res = await model.updateOne(
			{ _id: backup.docId },
			{
				...(Object.keys(set).length > 0 ? { $set: set } : {}),
				...(Object.keys(unset).length > 0 ? { $unset: unset } : {}),
			}
		);
		restored += res.modifiedCount;
	}
	return restored;
}
