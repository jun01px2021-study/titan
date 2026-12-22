// Snapshot sections of the items domain: `inventory` (private) and `loadout`
// (public). Both loaders are deterministic: they only read stored state (the
// random-from-favourites choices come from `GameLoadoutRoll`) and emit keys in
// a fixed order, so the snapshot ETag is stable. A painted name tag or title
// slot (#1357) shows its paint: `function` its colour, `gradient` its spec.
import {
	type ItemPaint,
	isPaintableItemType,
	paintColour,
	paintGradient,
} from "@hype/contracts/item-paint";
import { formatTitleGradient } from "@hype/contracts/title-gradient";
import {
	GameLoadoutRollModel,
	InventoryItemModel,
	LoadoutSlotModel,
	mongoose,
	StoreItemModel,
} from "@hype/db";
import {
	type InventorySection,
	LOADOUT_SLOT_KEYS,
	LOADOUT_SLOTS,
	type LoadoutSection,
	type LoadoutSlotView,
} from "@hype/game-contract";

import { isCollectableTier, withEffectFunctions } from "../../inventory";
import { NOT_WRAPPED, wrappedOnlyDefs } from "../../inventory/wrapped";
import type { SectionLoadCtx } from "../core/registry";
import type { ObjectId } from "../core/types";
import {
	activePreset,
	EMPTY_ITEM_FIELDS,
	type ItemDefLike,
	itemFields,
	itemRefOf,
	rollSlotId,
	slotKeyOfId,
} from "./common";
import { safeSteamTradeUrl } from "./trade";

/** Legacy hard-coded perk items (`titan/item/loadout/function.sp:52`). */
export const PERK_ITEM_IDS = { spoiler: 142 } as const;

const sortedRecord = (entries: Map<string, number>) =>
	Object.fromEntries(
		[...entries.entries()].sort(([a], [b]) => (a < b ? -1 : 1))
	);

const oid = (id: unknown) => new mongoose.Types.ObjectId(String(id));

export async function loadInventorySection(
	ctx: SectionLoadCtx
): Promise<InventorySection> {
	if (!(ctx.userId && ctx.profile)) {
		return {
			byType: {},
			consumables: {},
			maxSlots: 0,
			perks: { spoiler: false },
			hasSteamTradeUrl: false,
			used: 0,
		};
	}
	const groups = await InventoryItemModel.aggregate<{
		_id: ObjectId;
		n: number;
	}>([
		{ $match: { userId: oid(ctx.userId) } },
		{ $group: { _id: "$itemId", n: { $sum: 1 } } },
	]);
	const defs = await StoreItemModel.find(
		{ _id: { $in: groups.map((g) => g._id) } },
		{ legacyId: 1, parentId: 1, quality: 1, type: 1 }
	).lean<(ItemDefLike & { _id: ObjectId; parentId?: unknown })[]>();
	const defById = new Map(defs.map((d) => [String(d._id), d]));
	const byType = new Map<string, number>();
	const consumables = new Map<string, number>();
	let used = 0;
	let spoiler = false;
	for (const g of groups) {
		used += g.n;
		const def = defById.get(String(g._id));
		if (!def) {
			continue;
		}
		const type = def.type ?? "";
		byType.set(type, (byType.get(type) ?? 0) + g.n);
		// Collectable tiers are never used (#821): titan-consumables skips them.
		if (type === "Consumable" && !isCollectableTier(def)) {
			const ref = itemRefOf(def);
			consumables.set(ref, (consumables.get(ref) ?? 0) + g.n);
		}
		if (def.legacyId === PERK_ITEM_IDS.spoiler) {
			spoiler = true;
		}
	}
	return {
		byType: sortedRecord(byType),
		consumables: sortedRecord(consumables),
		maxSlots: Math.max(0, Math.trunc(Number(ctx.profile.maxSlots ?? 0))),
		perks: { spoiler },
		hasSteamTradeUrl: safeSteamTradeUrl(ctx.profile.tradeUrl) !== "",
		used,
	};
}

/**
 * The definition a loadout slot sends. Collectable tiers are never used
 * (#821), so none is sent from a consumable slot (equipped before #821) or a
 * random slot (rolled before #821; the roller never picks one now).
 */
function shownDef<T extends { parentId?: unknown; quality?: string | null }>(
	def: T | undefined,
	usedSlot: boolean
): T | undefined {
	return def && usedSlot && isCollectableTier(def) ? undefined : def;
}

/** Slot rows without an item held only as a wrapped present (#1351). */
async function withoutPresents<T extends { itemId?: ObjectId | null }>(
	userId: ObjectId,
	rows: T[]
): Promise<T[]> {
	const presents = await wrappedOnlyDefs(
		userId,
		rows.flatMap((r) => (r.itemId ? [r.itemId] : []))
	);
	return rows.filter((r) => !(r.itemId && presents.has(String(r.itemId))));
}

/**
 * A name tag or title slot as its paint shows it (#1357): the paint's colour
 * in `function`, a gradient paint's spec in `gradient`.
 */
function painted(
	view: LoadoutSlotView,
	paint: ItemPaint | null | undefined
): LoadoutSlotView {
	const colour = paint ? paintColour(paint) : "";
	if (!(paint && colour && isPaintableItemType(view.type))) {
		return view;
	}
	const gradient = paintGradient(paint);
	return {
		...view,
		function: colour,
		...(gradient ? { gradient: formatTitleGradient(gradient) } : {}),
	};
}

/**
 * The paint each worn name tag or title definition shows (#1357): the most
 * recently painted copy the owner holds unwrapped, like the site's name tags.
 */
async function paintsByDef(
	userId: ObjectId,
	defs: { _id: ObjectId; type?: string | null }[]
): Promise<Map<string, ItemPaint>> {
	const ids = defs.filter((d) => isPaintableItemType(d.type)).map((d) => d._id);
	const paints = new Map<string, ItemPaint>();
	if (ids.length === 0) {
		return paints;
	}
	const rows = await InventoryItemModel.find(
		{ itemId: { $in: ids }, paint: { $ne: null }, userId, ...NOT_WRAPPED },
		{ itemId: 1, paint: 1 }
	)
		.sort({ "paint.at": -1 })
		.lean();
	for (const row of rows) {
		const key = String(row.itemId);
		if (row.paint && !paints.has(key)) {
			paints.set(key, row.paint);
		}
	}
	return paints;
}

export async function loadLoadoutSection(
	ctx: SectionLoadCtx
): Promise<LoadoutSection> {
	if (!(ctx.userId && ctx.profile)) {
		return { preset: 0, slots: {} };
	}
	const userId = oid(ctx.userId);
	const preset = activePreset(ctx.profile);
	const [slotRows, rolls] = await Promise.all([
		LoadoutSlotModel.find({ preset, userId }, { itemId: 1, slot: 1 }).lean(),
		GameLoadoutRollModel.find(
			{ slot: { $regex: `^${preset}:` }, userId },
			{ inventoryId: 1, slot: 1 }
		).lean(),
	]);
	const rows = await withoutPresents(userId, slotRows);
	const rollRows = await InventoryItemModel.find(
		{
			_id: { $in: rolls.map((r) => r.inventoryId).filter(Boolean) },
			favourite: true,
			userId,
			...NOT_WRAPPED,
		},
		{ itemId: 1, paint: 1 }
	).lean();
	const rollItemOf = new Map(rollRows.map((r) => [String(r._id), r.itemId]));
	const rollPaintOf = new Map(rollRows.map((r) => [String(r._id), r.paint]));
	const itemIds = [
		...rows.map((r) => r.itemId).filter(Boolean),
		...rollRows.map((r) => r.itemId),
	];
	// Text items carry the function the game shows (the owner's own text of
	// a blank item, checked again), never the raw stored one.
	const defs = await withEffectFunctions(
		userId,
		await StoreItemModel.find(
			{ _id: { $in: itemIds } },
			{ function: 1, legacyId: 1, name: 1, parentId: 1, quality: 1, type: 1 }
		).lean()
	);
	const defById = new Map(defs.map((d) => [String(d._id), d]));
	const paintOf = await paintsByDef(userId, defs);
	const rollBySlot = new Map(rolls.map((r) => [r.slot, r]));
	const bySlot = new Map<string, LoadoutSlotView>();
	for (const row of rows) {
		const key = slotKeyOfId(row.slot);
		if (!key) {
			continue;
		}
		if (row.itemId) {
			const def = shownDef(
				defById.get(String(row.itemId)),
				LOADOUT_SLOTS[key]?.category === "Consumable"
			);
			if (def) {
				bySlot.set(
					key,
					painted(
						{ ...itemFields(def), random: false },
						paintOf.get(String(def._id))
					)
				);
			}
			continue;
		}
		const roll = rollBySlot.get(rollSlotId(preset, key));
		const itemId = roll?.inventoryId
			? rollItemOf.get(String(roll.inventoryId))
			: undefined;
		const def = shownDef(
			itemId ? defById.get(String(itemId)) : undefined,
			true
		);
		const view = {
			...(def ? itemFields(def) : EMPTY_ITEM_FIELDS),
			random: true,
		};
		// An empty roll reads no paint ("undefined" is no copy's id).
		bySlot.set(key, painted(view, rollPaintOf.get(String(roll?.inventoryId))));
	}
	const slots: Record<string, LoadoutSlotView> = {};
	for (const key of LOADOUT_SLOT_KEYS) {
		const view = bySlot.get(key);
		if (view) {
			slots[key] = view;
		}
	}
	return { preset, slots };
}
