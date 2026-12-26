// Reward items for the Challenge Factory: the legacy picker's item types,
// minus Titanium quality, crafted variants and Chemistry Sets
// (`isNeverDropped`), enforced server-side (legacy accepted any item id).
import { SEASON_FLAIR } from "@hype/contracts/flair-catalog";
import { SITE_ITEM_TYPE, siteItemFunction } from "@hype/contracts/site-items";
import { itemSearchFilter, StoreItemModel } from "@hype/db";

import { droppableFilter } from "../inventory/variants";
import { ChallengeError } from "./errors";
import { cleanItemText } from "./rules";

/** Item types offered by the legacy reward picker ("*Name Tag*" = any type containing it). */
export const REWARD_ITEM_TYPES = [
	"Miscellaneous",
	"Display",
	"Consumable",
	"Passive",
	"Battle Call",
	"Death Cry",
	"Medic Cry",
	"Dispenser Theme",
	"REM",
	"Emote",
	"Taunt",
	"Ubercharge Reaction",
	"Trail",
	"Name Dye",
	"Chat Dye",
] as const;
const NAME_TAG = /Name Tag/;
const MAX_QUANTITY = 1_000_000;

/**
 * Items that turn into money or paid perks when used (gift cards → wallet
 * credit, Titan+ passes, EXP packs). Root only: a mod-authored pack goes live
 * at once on a code the mod picks, so these would mint value.
 */
export const VALUE_ITEM_FUNCTION_RE = /^Item_(Gift|EXPPack)/i;

/** Non-root staff: at most this many of one reward item per pack/challenge. */
export const NON_ROOT_MAX_REWARD_QUANTITY = 5;
/** Non-root staff: packs need a finite number of uses (1..this). */
export const NON_ROOT_MAX_USES = 1000;

const PICKABLE = [
	{ type: { $in: [...REWARD_ITEM_TYPES] } },
	{ type: NAME_TAG },
];

/** The looks of a season (Santa Hat 2026, #1628), which are only earned. */
const SEASON_LOOKS = {
	function: {
		$in: SEASON_FLAIR.map(({ id }) =>
			siteItemFunction({ id, source: "flair" })
		),
	},
	type: SITE_ITEM_TYPE,
};

/** Who picks the rewards, and for what. */
export interface RewardPicker {
	isRoot?: boolean;
	/** Season looks too: for campaigns, which give a player each look once. */
	seasonLooks?: boolean;
}

const rewardItemFilter = (seasonLooks: boolean) => ({
	$or: seasonLooks ? [...PICKABLE, SEASON_LOOKS] : PICKABLE,
	...droppableFilter(),
});

/** Reward filter for a staff member (non-root: no value items). */
const rewardItemFilterFor = ({
	isRoot = false,
	seasonLooks = false,
}: RewardPicker) =>
	isRoot
		? rewardItemFilter(seasonLooks)
		: {
				...rewardItemFilter(seasonLooks),
				function: { $not: VALUE_ITEM_FUNCTION_RE },
			};

/** Most of one reward item this staff member may attach. */
export const maxRewardQuantity = (isRoot: boolean) =>
	isRoot ? MAX_QUANTITY : NON_ROOT_MAX_REWARD_QUANTITY;

export interface RewardInput {
	itemId: string;
	quantity: number;
}

/** Reward item search for the picker (legacy select2, min 3 characters). */
export async function searchRewardItems(
	query: string,
	{ limit = 50, ...picker }: RewardPicker & { limit?: number } = {}
) {
	const q = query.trim();
	if (q.length < 3) {
		return [];
	}
	const items = await StoreItemModel.find(
		{ ...rewardItemFilterFor(picker), ...itemSearchFilter(q) },
		{ image: 1, legacyId: 1, name: 1, quality: 1, type: 1 }
	)
		.sort({ type: 1, name: 1 })
		.limit(limit)
		.lean();
	return items.map((i) => ({
		id: String(i._id),
		image: i.image ?? "",
		legacyItemId: typeof i.legacyId === "number" ? i.legacyId : null,
		name: cleanItemText(i.name),
		quality: i.quality ?? "",
		type: i.type ?? "",
	}));
}

export interface RewardLine {
	itemId: string;
	name: string;
	quantity: number;
}

/** The most of one item a list of rewards gives, over all its rows. */
function mostOfOneItem(rewards: readonly RewardInput[]): number {
	const total = new Map<string, number>();
	for (const { itemId, quantity } of rewards) {
		total.set(itemId, (total.get(itemId) ?? 0) + quantity);
	}
	return Math.max(0, ...total.values());
}

/**
 * Check the rewards a staff member attaches (types, Titanium, value items and
 * quantity caps for non-root) and return them with item names for the audit
 * log. `places`: the rewards of each step, bonus or prize; the cap is for one
 * item in one place.
 */
export async function assertRewardPlaces(
	places: readonly (readonly RewardInput[])[],
	{ isRoot = false, seasonLooks = false }: RewardPicker = {}
): Promise<RewardLine[]> {
	const rewards = places.flat();
	if (rewards.length === 0) {
		return [];
	}
	const ids = [...new Set(rewards.map((r) => r.itemId))];
	const items = await StoreItemModel.find(
		{ ...rewardItemFilter(seasonLooks), _id: { $in: ids } },
		{ function: 1, name: 1 }
	).lean();
	if (items.length !== ids.length) {
		throw new ChallengeError("INVALID_INPUT", {
			message: "One or more reward items are not allowed.",
		});
	}
	if (
		!isRoot &&
		items.some((i) => VALUE_ITEM_FUNCTION_RE.test(String(i.function ?? "")))
	) {
		throw new ChallengeError("FORBIDDEN", {
			message:
				"Gift cards, Titan+ passes and EXP packs can only be attached by root.",
		});
	}
	const max = maxRewardQuantity(isRoot);
	for (const r of rewards) {
		if (!Number.isInteger(r.quantity) || r.quantity < 1 || r.quantity > max) {
			throw new ChallengeError("INVALID_INPUT", {
				message: `Reward quantity must be between 1 and ${max}.`,
			});
		}
	}
	if (places.some((place) => mostOfOneItem(place) > max)) {
		throw new ChallengeError("INVALID_INPUT", {
			message: `A reward can have at most ${max} of the same item.`,
		});
	}
	const names = new Map(
		items.map((i) => [String(i._id), cleanItemText(i.name)])
	);
	return rewards.map((r) => ({
		itemId: r.itemId,
		name: names.get(r.itemId) ?? r.itemId,
		quantity: r.quantity,
	}));
}

/** The rewards of one place: a step, a bonus or a contract. */
export const assertRewardItems = (
	rewards: readonly RewardInput[],
	picker?: RewardPicker
) => assertRewardPlaces([rewards], picker);

/** "3 × Name Tag, 1 × Trail" for the staff audit log. */
export const describeRewards = (lines: RewardLine[]) =>
	lines.length === 0
		? "no item rewards"
		: lines.map((l) => `${l.quantity} × ${l.name}`).join(", ");
