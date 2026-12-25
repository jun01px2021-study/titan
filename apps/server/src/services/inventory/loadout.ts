// Loadout — loadout.php / load_inventory_items_for_loadout.php (reads) and
// equip_item.php, random_item.php, unequip_item.php,
// unequip_all.php and the active preset (loadout.php POST loadout_preset).

import type { ItemCopyView } from "@hype/contracts/item-copy";
import { isMiniHatSlot, MINI_HAT_SLOT_IDS } from "@hype/contracts/mini-hats";
import { otherNameTagSlot } from "@hype/contracts/name-tags";
import { PET_SLOT_ID, PETS_PUBLIC } from "@hype/contracts/pets";
import { TITLE_SLOT_ID } from "@hype/contracts/player-titles";
import { isWornMedal, WORN_MEDAL_SLOT_ID } from "@hype/contracts/worn-medals";
import {
	InventoryItemModel,
	LoadoutSlotModel,
	type mongoose,
	ProfileModel,
	StoreItemModel,
} from "@hype/db";
import { type TxOptions, withTransaction } from "@hype/db/lib/tx";

import { takeOffLostLook } from "../flair/lost-look";
import { takeOffPreset } from "../tf2/creations/drafts";
import { forgetEquippedTitle } from "../titles/equipped";
import { takeOffLostWardrobe } from "../wardrobe/equip";
import {
	canRandomizeSlot,
	type ItemDefView,
	itemFitsSlot,
	LOADOUT_PRESETS,
	LOADOUT_SLOT_BY_ID,
	LOADOUT_SLOTS,
	type LoadoutSlotDef,
	SHOWN_LOADOUT_SLOTS,
	type StoreItemLike,
	toItemDefView,
} from "./catalog";
import { assertNotCollectable } from "./collectables";
import type { CopyMarks } from "./copy-marks";
import { InventoryError, itemNotFound } from "./errors";
import { inventoryCopies, withCopy } from "./item-copies";
import { assertEquippableEffect } from "./item-text";
import type { Owner } from "./items";
import { randomSlotDetails } from "./loadout-random";
import {
	assertRealPet,
	isExactCopySlot,
	takeOffLostCopies,
	wornInSlot,
} from "./pets/pet-slot";
import { takeOffLostPetTitles } from "./pets/title-slot";
import type { WornCandidate } from "./worn-copy";
import { NOT_WRAPPED, refuseIfWrapped } from "./wrapped";

type ObjectId = mongoose.Types.ObjectId;
type ClientSession = mongoose.ClientSession;
type Id = string | ObjectId;

/**
 * Unequip item definitions the user no longer owns a copy of (sold, deleted,
 * consumed, deposited, listed, traded or refunded). Call it inside the same
 * transaction as the removal. With `itemIds` only those definitions are
 * checked; without, every equipped slot of the user is re-validated.
 * Returns the number of slots cleared. A look worn on the website whose last
 * copy left comes off as well (../flair/lost-look.ts, ../wardrobe/equip.ts),
 * and so does every pet and hat whose own copy left (./pets/pet-slot.ts). A pet title
 * comes off a pet that left (./pets/title-slot.ts).
 */
export async function pruneLoadout(
	userId: Id,
	{ itemIds, session }: { itemIds?: Id[]; session?: ClientSession } = {}
): Promise<number> {
	await takeOffLostLook(userId, session);
	await takeOffLostWardrobe(userId, session);
	const exact = await takeOffLostCopies(userId, session);
	await takeOffLostPetTitles(userId, session);
	const candidates = itemIds
		? [...new Set(itemIds.map(String))]
		: (
				await LoadoutSlotModel.distinct(
					"itemId",
					{ itemId: { $ne: null }, userId },
					{ session }
				)
			).map(String);
	if (candidates.length === 0) {
		return exact;
	}
	const owned = new Set(
		// A wrapped present (#1351) does not keep its definition worn.
		(
			await InventoryItemModel.distinct(
				"itemId",
				{ itemId: { $in: candidates }, userId, ...NOT_WRAPPED },
				{ session }
			)
		).map(String)
	);
	const gone = candidates.filter((id) => !owned.has(id));
	if (gone.length === 0) {
		return exact;
	}
	const wornTitle = await LoadoutSlotModel.exists({
		itemId: { $in: gone },
		slot: TITLE_SLOT_ID,
		userId,
	}).session(session ?? null);
	const res = await LoadoutSlotModel.deleteMany(
		{ itemId: { $in: gone }, userId },
		{ session }
	);
	if (wornTitle) {
		forgetEquippedTitle(userId);
	}
	return exact + res.deletedCount;
}

function assertSlot(preset: number, slot: number): LoadoutSlotDef {
	if (!Number.isInteger(preset) || preset < 0 || preset >= LOADOUT_PRESETS) {
		throw new InventoryError(400, "INVALID_PRESET", "Invalid loadout preset.");
	}
	const def = LOADOUT_SLOT_BY_ID.get(slot);
	if (!def) {
		throw new InventoryError(400, "INVALID_SLOT", "Invalid loadout slot.");
	}
	return def;
}

/** Put a copy in a slot (it keeps which copy, #1621), or "random" (null). */
async function upsertSlot(
	owner: Owner,
	preset: number,
	slot: number,
	copy: { _id: ObjectId; itemId: ObjectId } | null,
	session?: ClientSession
) {
	await LoadoutSlotModel.updateOne(
		{ preset, slot, userId: owner.userId },
		{
			$set: {
				itemId: copy?.itemId ?? null,
				steamId: owner.steamId,
				...(copy ? { inventoryId: copy._id } : {}),
			},
			$setOnInsert: { preset, slot, userId: owner.userId },
			...(copy ? {} : { $unset: { inventoryId: 1 } }),
		},
		// No `session` key at all without one: an explicit `session: undefined`
		// would opt out of an ambient transaction (game events, @hype/db tx).
		session ? { session, upsert: true } : { upsert: true }
	);
}

/**
 * Point the slot the user's copies of `itemId` remember (the default slot of
 * their next equip) from `from` to `to`, for a release that moves an item to
 * another slot. Only the slot changes: never the owner or the row.
 */
export async function moveRememberedSlot(
	userId: Id,
	itemId: Id,
	slots: { from: number; to: number },
	session: ClientSession
): Promise<void> {
	await InventoryItemModel.updateMany(
		{ itemId, loadoutSlot: slots.from, userId },
		{ $set: { loadoutSlot: slots.to } },
		{ session }
	);
}

/**
 * Equip an owned item (by InventoryItem id); stores the item definition like
 * legacy, and the copy. Runs in a transaction that also writes the inventory
 * row, so it conflicts with a concurrent sell/delete/deposit of that row instead of
 * equipping an item that is being removed. With a session already in a
 * transaction it joins that one, so it sees a copy granted there.
 */
export function equipItem(
	owner: Owner,
	inventoryId: Id,
	preset: number,
	slot: number,
	options?: TxOptions
) {
	return withTransaction(async (session) => {
		const def = assertSlot(preset, slot);
		// A wrapped present (#1351) is never worn: ITEM_WRAPPED.
		const row = await InventoryItemModel.findOneAndUpdate(
			{ _id: inventoryId, userId: owner.userId, ...NOT_WRAPPED },
			// A pet or a mini hat remembers no slot: a remembered slot stays when
			// it is taken off and keeps a copy out of every gift.
			{ $set: { loadoutSlot: isExactCopySlot(slot) ? null : slot } },
			{ returnDocument: "after", session }
		).lean();
		if (!row) {
			await refuseIfWrapped(
				{ _id: inventoryId, userId: owner.userId },
				"equipped",
				session
			);
			throw itemNotFound();
		}
		const item = await StoreItemModel.findById(row.itemId, null, {
			session,
		}).lean();
		if (!item) {
			throw itemNotFound();
		}
		if (!itemFitsSlot(item, def)) {
			throw new InventoryError(
				400,
				"WRONG_SLOT",
				`This item cannot be equipped in the ${def.label} slot.`
			);
		}
		if (slot === PET_SLOT_ID) {
			assertRealPet(row);
		}
		assertEquippableEffect(item);
		if (slot === WORN_MEDAL_SLOT_ID && !isWornMedal(item.function)) {
			throw new InventoryError(
				400,
				"WRONG_SLOT",
				"Only a level medal can be worn in game."
			);
		}
		// A collectable tier is worn as a cosmetic but never used (#821).
		if (def.category === "Consumable") {
			assertNotCollectable(item, "equip");
		}
		const movedFrom = await moveFromPartnerSlot(
			owner,
			preset,
			slot,
			row,
			session
		);
		await upsertSlot(owner, preset, slot, row, session);
		if (slot === TITLE_SLOT_ID) {
			forgetEquippedTitle(owner.userId);
		}
		const favourite = await InventoryItemModel.exists({
			favourite: true,
			itemId: item._id,
			userId: owner.userId,
		}).session(session);
		const copies = await inventoryCopies([row._id], owner.userId, session);
		return {
			...def,
			favourite: Boolean(favourite),
			item: withCopy(toItemDefView(item), copies.get(String(row._id))),
			/** The other name tag or hat slot this was taken out of, or null. */
			movedFrom,
			poolSize: null,
			random: false,
			rolled: null,
		};
	}, options);
}

/**
 * One name tag is never worn in both name tag slots, and one mini hat copy
 * (#1998) never in two of the six hat slots: equipping it into one takes it out
 * of the other (same preset), in the same transaction. Returns the slot it was
 * taken from, or null.
 */
async function moveFromPartnerSlot(
	owner: Owner,
	preset: number,
	slot: number,
	copy: { _id: ObjectId; itemId: ObjectId },
	session: ClientSession
): Promise<number | null> {
	const inPreset = { preset, userId: owner.userId };
	if (isMiniHatSlot(slot)) {
		const others = MINI_HAT_SLOT_IDS.filter((one) => one !== slot);
		const taken = await LoadoutSlotModel.findOneAndDelete(
			{ ...inPreset, inventoryId: copy._id, slot: { $in: others } },
			{ session }
		).lean();
		return taken?.slot ?? null;
	}
	const other = otherNameTagSlot(slot);
	if (other === null) {
		return null;
	}
	const res = await LoadoutSlotModel.deleteOne(
		{ ...inPreset, itemId: copy.itemId, slot: other },
		{ session }
	);
	return res.deletedCount > 0 ? other : null;
}

/**
 * "Random Item" (item_id 0): a favourite of the slot category, rolled by the
 * game items domain (services/game/items/rolls.ts) right away and on every connect.
 * Never the title slot: a title is only shown when the player picks it (#945).
 */
export async function randomizeSlot(
	owner: Owner,
	preset: number,
	slot: number,
	session?: ClientSession
) {
	const def = assertSlot(preset, slot);
	if (!canRandomizeSlot(slot)) {
		throw new InventoryError(
			400,
			"NOT_RANDOM",
			`The ${def.label} slot cannot be random.`
		);
	}
	await upsertSlot(owner, preset, slot, null, session);
	return { ...def, favourite: false, item: null, random: true };
}

export async function unequipSlot(owner: Owner, preset: number, slot: number) {
	const def = assertSlot(preset, slot);
	await LoadoutSlotModel.deleteOne({ preset, slot, userId: owner.userId });
	if (slot === TITLE_SLOT_ID) {
		forgetEquippedTitle(owner.userId);
	}
	return {
		...def,
		favourite: false,
		item: null,
		poolSize: null,
		random: false,
		rolled: null,
	};
}

/** Empties a preset: its slots, its weapon picks and the TF2 loadouts it
 * wears (#1726). The saved loadouts themselves stay. */
export async function clearPreset(owner: Owner, preset: number) {
	if (!Number.isInteger(preset) || preset < 0 || preset >= LOADOUT_PRESETS) {
		throw new InventoryError(400, "INVALID_PRESET", "Invalid loadout preset.");
	}
	const inPreset = { preset, userId: owner.userId };
	// One after the other: a game event runs this in its transaction.
	const slots = await LoadoutSlotModel.deleteMany(inPreset);
	const taken = await takeOffPreset(owner.userId, preset);
	forgetEquippedTitle(owner.userId);
	return { cleared: slots.deletedCount + taken };
}

export async function setActivePreset(owner: Owner, preset: number) {
	if (!Number.isInteger(preset) || preset < 0 || preset >= LOADOUT_PRESETS) {
		throw new InventoryError(400, "INVALID_PRESET", "Invalid loadout preset.");
	}
	await ProfileModel.updateOne(
		{ userId: owner.userId },
		{ $set: { "gameSettings.loadoutPreset": preset } }
	);
	// Another preset may hold another title (or none).
	forgetEquippedTitle(owner.userId);
	return { preset };
}

/* ---------------------------------- reads --------------------------------- */

export interface LoadoutSlotView extends LoadoutSlotDef {
	/** Title slot: the copy that is worn, whose styles can be picked (#1678). */
	copyId?: string;
	favourite: boolean;
	/** With what the worn copy has. */
	item: (ItemDefView & ItemCopyView) | null;
	/** Random slots: favourite item definitions that fit (null otherwise). */
	poolSize: number | null;
	random: boolean;
	/** Random slots: the favourite the game uses now. */
	rolled: (ItemDefView & ItemCopyView) | null;
	/** Title slot: the size of the worn copy when it was resized (#1676). */
	titleSize?: CopyMarks["titleSize"];
}

interface HeldCopy extends WornCandidate {
	_id: ObjectId;
	favourite?: boolean;
	itemId: ObjectId;
}

/** The player's unwrapped copies of `itemIds`, by item id, oldest first. */
async function ownCopies(
	userId: Id,
	itemIds: string[]
): Promise<Map<string, HeldCopy[]>> {
	const copies = await InventoryItemModel.find(
		{ itemId: { $in: itemIds }, userId, ...NOT_WRAPPED },
		{
			favourite: 1,
			itemId: 1,
			paint: 1,
			styles: 1,
			titleSize: 1,
			unusual: 1,
		}
	)
		.sort({ _id: 1 })
		.lean<HeldCopy[]>();
	return Map.groupBy(copies, (copy) => String(copy.itemId));
}

/** Title slot: the copy that is worn and its size. */
const titleFields = (
	copyId: string,
	copy: ItemCopyView | undefined
): Pick<LoadoutSlotView, "copyId" | "titleSize"> => ({
	copyId,
	...(copy?.titleSize ? { titleSize: copy.titleSize } : {}),
});

const slotKey = (row: { preset: number; slot: number }) =>
	`${row.preset}:${row.slot}`;

/**
 * loadout.php: every preset with every slot. Slots whose item the user no
 * longer owns are shown empty (defence in depth; removal paths prune them).
 * Random slots carry their current roll and the size of their favourite pool.
 * The Pet slot is left out until players have pets; `pets` adds it for staff.
 */
export async function getLoadout(
	userId: Id,
	{ pets = PETS_PUBLIC }: { pets?: boolean } = {}
) {
	const rows = await LoadoutSlotModel.find({ userId }).lean();
	const itemIds = [
		...new Set(rows.filter((r) => r.itemId).map((r) => String(r.itemId))),
	];
	const [defs, held, random] = await Promise.all([
		StoreItemModel.find({ _id: { $in: itemIds } }).lean(),
		ownCopies(userId, itemIds),
		randomSlotDetails(
			userId,
			rows.filter((r) => !r.itemId)
		),
	]);
	const defMap = new Map(
		defs.map((d) => [String(d._id), toItemDefView(d as StoreItemLike)])
	);
	// "<preset>:<slot>" → the copy that is worn there.
	const worn = new Map<string, string>();
	for (const row of rows) {
		const copies = row.itemId ? held.get(String(row.itemId)) : undefined;
		const copy = wornInSlot(row.slot, copies ?? [], row.inventoryId);
		if (copy) {
			worn.set(slotKey(row), String(copy._id));
		}
	}
	const copies = await inventoryCopies([...new Set(worn.values())], userId);
	const bySlot = new Map(rows.map((r) => [slotKey(r), r]));
	const viewOf = (def: LoadoutSlotDef, preset: number): LoadoutSlotView => {
		const key = slotKey({ preset, slot: def.slot });
		const row = bySlot.get(key);
		const id = row?.itemId ? String(row.itemId) : "";
		const isRandom = Boolean(row && !row.itemId);
		const details = random.get(key);
		const item = defMap.get(id);
		const copyId = worn.get(key);
		const copy = copies.get(copyId ?? "");
		return {
			...def,
			...(copyId && item && def.slot === TITLE_SLOT_ID
				? titleFields(copyId, copy)
				: {}),
			favourite: (held.get(id) ?? []).some((one) => one.favourite),
			item: copyId && item ? withCopy(item, copy) : null,
			poolSize: isRandom ? (details?.poolSize ?? 0) : null,
			random: isRandom,
			rolled: details?.rolled ?? null,
		};
	};
	const presets = Array.from({ length: LOADOUT_PRESETS }, (_, preset) => ({
		preset,
		slots: (pets ? LOADOUT_SLOTS : SHOWN_LOADOUT_SLOTS).map((def) =>
			viewOf(def, preset)
		),
	}));
	return { presets };
}

/** One slot of `getLoadout` (the answer of a slot change). */
export async function getLoadoutSlot(
	userId: Id,
	preset: number,
	slot: number
): Promise<LoadoutSlotView> {
	const def = assertSlot(preset, slot);
	const { presets } = await getLoadout(userId, { pets: true });
	return (
		presets[preset]?.slots.find((s) => s.slot === slot) ?? {
			...def,
			favourite: false,
			item: null,
			poolSize: null,
			random: false,
			rolled: null,
		}
	);
}
