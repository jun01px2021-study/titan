// Snapshot section `inventory` (private) of the items domain. The `loadout`
// section is in ./loadout-section.ts. Both loaders are deterministic: they only
// read stored state and emit keys in a fixed order, so the snapshot ETag is
// stable.
import { failChanceOf } from "@hype/contracts/item-fail-chance";
import { InventoryItemModel, mongoose, StoreItemModel } from "@hype/db";
import type { InventorySection } from "@hype/game-contract";

import { isCollectableTier } from "../../inventory";
import type { SectionLoadCtx } from "../core/registry";
import type { ObjectId } from "../core/types";
import { type ItemDefLike, itemRefOf } from "./common";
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
