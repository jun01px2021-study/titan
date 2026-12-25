// Snapshot sections of the items domain: `inventory` (private) and `loadout`
// (public). Both loaders are deterministic: they only read stored state (the
// random-from-favourites choices come from `GameLoadoutRoll`) and emit keys in
// a fixed order, so the snapshot ETag is stable. A painted name tag or title
// slot (#1357) shows its paint: `function` its colour, `gradient` its spec.
// An Unusual item (contracts/unusual-effects.ts: titles, gravestones, emotes, AFK
// sprites) has its effect in `unusual`. The
// styles of the copy (#1678) are already in it: still colours have no
// `gradient`, a quiet one has no `unusual`.
import { failChanceOf } from "@hype/contracts/item-fail-chance";
import {
	type ItemPaint,
	isColouredTextType,
	isPaintableItemType,
	isTintedItemType,
	paintColour,
	paintGradient,
} from "@hype/contracts/item-paint";
import { isMiniHatSlot } from "@hype/contracts/mini-hats";
import {
	formatTitleGradient,
	parseTitleGradient,
} from "@hype/contracts/title-gradient";
import {
	unusualGameSpec,
	unusualView,
} from "@hype/contracts/unusual-effect-list";
import { canBeUnusual } from "@hype/contracts/unusual-effects";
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
import { wornInSlot } from "../../inventory/pets/pet-slot";
import { hasStyle } from "../../inventory/style-view";
import { CHANGED_COPY, type WornCandidate } from "../../inventory/worn-copy";
import { NOT_WRAPPED, wrappedOnlyDefs } from "../../inventory/wrapped";
import { titleItemColour } from "../../titles/equipped";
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
import { addWornPet } from "./pet-slot";
import { safeSteamTradeUrl } from "./trade";

/**
 * Legacy hard-coded perk items (`titan/item/loadout/function.sp:52`). They are
 * passive whatever type staff give them.
 */
export const PERK_ITEM_IDS = { spoiler: 142 } as const;

const sortedRecord = (entries: Map<string, number>) =>
	Object.fromEntries(
		[...entries.entries()].sort(([a], [b]) => (a < b ? -1 : 1))
	);

/** An item that works while it is owned, without a loadout slot (#308). */
const isPassive = (def: ItemDefLike): boolean =>
	def.type === "Passive" || def.legacyId === PERK_ITEM_IDS.spoiler;

const oid = (id: unknown) => new mongoose.Types.ObjectId(String(id));

export async function loadInventorySection(
	ctx: SectionLoadCtx
): Promise<InventorySection> {
	if (!(ctx.userId && ctx.profile)) {
		return {
			byType: {},
			consumables: {},
			maxSlots: 0,
			passives: {},
			perks: { spoiler: false },
			hasSteamTradeUrl: false,
			used: 0,
		};
	}
	const groups = await InventoryItemModel.aggregate<{
		_id: ObjectId;
		n: number;
		wrapped: number;
	}>([
		{ $match: { userId: oid(ctx.userId) } },
		{
			$group: {
				_id: "$itemId",
				n: { $sum: 1 },
				// `wrap` is absent or null on a copy that is no present.
				wrapped: { $sum: { $cond: [{ $gt: ["$wrap", null] }, 1, 0] } },
			},
		},
	]);
	const defs = await StoreItemModel.find(
		{ _id: { $in: groups.map((g) => g._id) } },
		{
			failChance: 1,
			function: 1,
			legacyId: 1,
			parentId: 1,
			quality: 1,
			type: 1,
		}
	).lean<
		(ItemDefLike & {
			_id: ObjectId;
			failChance?: number | null;
			parentId?: unknown;
		})[]
	>();
	const defById = new Map(defs.map((d) => [String(d._id), d]));
	const byType = new Map<string, number>();
	const consumables = new Map<string, number>();
	const failChances = new Map<string, number>();
	const passives = new Map<string, number>();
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
			const failChance = failChanceOf(def);
			if (failChance > 0) {
				failChances.set(ref, failChance);
			}
		}
		// A present does nothing until its owner unwraps it (#1351).
		const working = g.n - g.wrapped;
		if (working > 0 && isPassive(def)) {
			passives.set(itemRefOf(def), working);
			spoiler ||= def.legacyId === PERK_ITEM_IDS.spoiler;
		}
	}
	return {
		byType: sortedRecord(byType),
		consumables: sortedRecord(consumables),
		...(failChances.size > 0 ? { failChances: sortedRecord(failChances) } : {}),
		maxSlots: Math.max(0, Math.trunc(Number(ctx.profile.maxSlots ?? 0))),
		passives: sortedRecord(passives),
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
 * A slot as its paint shows it (#1357): of a name tag or title the paint's
 * colour in `function`, a gradient paint's spec in `gradient`. A trail or
 * backbling (#309) keeps its `function` and has the whole spec in `paint`.
 */
function painted(
	view: LoadoutSlotView,
	paint: ItemPaint | null | undefined
): LoadoutSlotView {
	const colour = paint ? paintColour(paint) : "";
	if (paint && colour && isTintedItemType(view.type)) {
		return { ...view, paint: paint.spec };
	}
	if (!(paint && colour && isColouredTextType(view.type))) {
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
 * A slot in still colours (#1678): the paint's or the item's one colour, and
 * no gradient, neither of the paint nor of the item's own `function`.
 */
function stilled(view: LoadoutSlotView): LoadoutSlotView {
	const { gradient: _moving, ...still } = view;
	return parseTitleGradient(view.function)
		? { ...still, function: titleItemColour(view) }
		: still;
}

/**
 * What one copy adds to its item: its paint (#1357), Unusual effect (#1449)
 * and styles (#1678).
 */
interface CopyMarks {
	paint?: ItemPaint | null;
	styles?: readonly string[] | null;
	unusual?: number | null;
}

/** A slot as the worn copy shows it: painted, styled and with its effect. */
function marked(
	view: LoadoutSlotView,
	marks: CopyMarks | undefined
): LoadoutSlotView {
	const paint = painted(view, marks?.paint);
	const shown =
		hasStyle(marks, "still") && isColouredTextType(view.type)
			? stilled(paint)
			: paint;
	const effect = canBeUnusual(view.type) ? unusualView(marks?.unusual) : null;
	const unusual =
		effect && !hasStyle(marks, "quiet") ? unusualGameSpec(effect.id) : null;
	return {
		...shown,
		...(unusual ? { unusual } : {}),
		// The menu names the copy in a quiet style too (#1724).
		...(effect ? { unusualName: effect.name } : {}),
	};
}

const marksOfRow = ({ paint, styles, unusual }: CopyMarks): CopyMarks => ({
	paint,
	styles,
	unusual,
});

type HeldCopy = WornCandidate & { _id: ObjectId; itemId: ObjectId };

/**
 * The copies a worn paintable item or building title may show, by item id: the
 * `picked` ones and those that look different, of all they hold unwrapped.
 * Which one it is, is the site's choice (../../inventory/worn-copy.ts), so the
 * look is that of the title over the head, a resized one (#1676) too.
 */
async function copiesByDef(
	userId: ObjectId,
	defs: { _id: ObjectId; type?: string | null }[],
	picked: ObjectId[]
): Promise<Map<string, HeldCopy[]>> {
	const ids = defs
		.filter((d) => isPaintableItemType(d.type) || canBeUnusual(d.type))
		.map((d) => d._id);
	if (ids.length === 0) {
		return new Map();
	}
	const rows = await InventoryItemModel.find(
		{
			$or: [...CHANGED_COPY, { _id: { $in: picked } }],
			itemId: { $in: ids },
			userId,
			...NOT_WRAPPED,
		},
		{ itemId: 1, paint: 1, styles: 1, titleSize: 1, unusual: 1 }
	)
		.sort({ _id: 1 })
		.lean<HeldCopy[]>();
	return Map.groupBy(rows, (row) => String(row.itemId));
}

/**
 * A slot with one item in it, in the look of the copy that is worn. A mini hat
 * is one exact copy (#1998): without it there is no hat, so null.
 */
function wornView(
	row: { inventoryId?: unknown; slot: number },
	def: ItemDefLike,
	copies: HeldCopy[] = []
): LoadoutSlotView | null {
	const worn = wornInSlot(row.slot, copies, row.inventoryId);
	if (!worn && isMiniHatSlot(row.slot)) {
		return null;
	}
	return marked(
		{ ...itemFields(def), random: false },
		worn && marksOfRow(worn)
	);
}

export async function loadLoadoutSection(
	ctx: Pick<SectionLoadCtx, "profile" | "userId"> &
		Partial<Pick<SectionLoadCtx, "server">>
): Promise<LoadoutSection> {
	if (!(ctx.userId && ctx.profile)) {
		return { preset: 0, slots: {} };
	}
	const userId = oid(ctx.userId);
	const preset = activePreset(ctx.profile, ctx.server);
	const [slotRows, rolls] = await Promise.all([
		LoadoutSlotModel.find(
			{ preset, userId },
			{ inventoryId: 1, itemId: 1, slot: 1 }
		).lean(),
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
		{ itemId: 1, paint: 1, styles: 1, unusual: 1 }
	).lean();
	const rollItemOf = new Map(rollRows.map((r) => [String(r._id), r.itemId]));
	const rollMarksOf = new Map<string, CopyMarks>(
		rollRows.map((r) => [String(r._id), marksOfRow(r)])
	);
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
	const copiesOf = await copiesByDef(
		userId,
		defs,
		rows.flatMap((r) => (r.inventoryId ? [r.inventoryId] : []))
	);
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
			const view = def && wornView(row, def, copiesOf.get(String(def._id)));
			if (view) {
				bySlot.set(key, view);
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
		// An empty roll reads no marks ("undefined" is no copy's id).
		bySlot.set(key, marked(view, rollMarksOf.get(String(roll?.inventoryId))));
	}
	await addWornPet(userId, rows, bySlot, ctx.profile.plusUntil);
	const slots: Record<string, LoadoutSlotView> = {};
	for (const key of LOADOUT_SLOT_KEYS) {
		const view = bySlot.get(key);
		if (view) {
			slots[key] = view;
		}
	}
	return { preset, slots };
}
