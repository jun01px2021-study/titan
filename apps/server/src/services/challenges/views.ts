// Read-model helpers shared by the hub, leaderboards and factory.
import type { RewardView, UserView } from "@hype/contracts/challenges";
import { titleColourCode } from "@hype/contracts/player-titles";
import {
	ChallengeRewardModel,
	ChallengeSetRewardModel,
	type mongoose,
	StoreItemModel,
} from "@hype/db";
import { loadProfileCards } from "../core/user-cards";
import { fixRandomRewards } from "./fixed-rewards";
import { cleanItemText, rewardLabel } from "./rules";

type Id = mongoose.Types.ObjectId;

export type { RewardView, UserView } from "@hype/contracts/challenges";

interface RewardRow {
	itemId: Id;
	quantity: number;
}

/** Reward rows with their items, grouped by the id each row has under `key`. */
export async function rewardViews<K extends string>(
	rows: (RewardRow & Record<K, Id>)[],
	key: K
): Promise<Map<string, RewardView[]>> {
	const itemIds = [...new Set(rows.map((r) => String(r.itemId)))];
	const items = itemIds.length
		? await StoreItemModel.find(
				{ _id: { $in: itemIds } },
				{
					description: 1,
					function: 1,
					image: 1,
					legacyId: 1,
					name: 1,
					quality: 1,
					type: 1,
				}
			).lean()
		: [];
	const byId = new Map(items.map((i) => [String(i._id), i]));
	const out = new Map<string, RewardView[]>();
	for (const row of rows) {
		const item = byId.get(String(row.itemId));
		if (!item) {
			continue;
		}
		const legacyItemId =
			typeof item.legacyId === "number" ? item.legacyId : null;
		const color = titleColourCode(item);
		const view: RewardView = {
			...(color ? { color } : {}),
			description: cleanItemText(item.description ?? ""),
			image: item.image ?? "",
			itemId: String(item._id),
			label: rewardLabel({
				legacyItemId,
				name: item.name,
				quality: item.quality ?? "",
				quantity: row.quantity,
				type: item.type ?? "",
			}),
			legacyItemId,
			name: cleanItemText(item.name),
			quality: item.quality ?? "",
			quantity: row.quantity,
			type: item.type ?? "",
		};
		const k = String(row[key]);
		const list = out.get(k) ?? [];
		list.push(view);
		out.set(k, list);
	}
	// Legacy: ORDER BY item_name ASC
	for (const list of out.values()) {
		list.sort((a, b) => a.name.localeCompare(b.name));
	}
	return out;
}

/** The rows, without random items for the ids in `fixed` (fixed-rewards.ts). */
async function rowsShown<K extends string, R extends RewardRow & Record<K, Id>>(
	rows: R[],
	key: K,
	fixed: ReadonlySet<string>
): Promise<R[]> {
	const idOf = (row: R) => String(row[key]);
	const paid = rows.filter((row) => fixed.has(idOf(row)));
	return paid.length === 0
		? rows
		: [
				...rows.filter((row) => !fixed.has(idOf(row))),
				...(await fixRandomRewards(paid, idOf)),
			];
}

/**
 * challenge_reward rows keyed by challenge id. The challenges in `fixed` show
 * what they pay after an unlock with gems.
 */
export async function challengeRewards(
	challengeIds: Id[],
	fixed: ReadonlySet<string> = new Set()
) {
	if (challengeIds.length === 0) {
		return new Map<string, RewardView[]>();
	}
	const rows = await ChallengeRewardModel.find(
		{ challengeId: { $in: challengeIds } },
		{ challengeId: 1, itemId: 1, quantity: 1 }
	).lean();
	return rewardViews(
		await rowsShown(rows, "challengeId", fixed),
		"challengeId"
	);
}

/** challenge_set_reward rows keyed by set id; `fixed` as in challengeRewards. */
export async function setRewards(
	setIds: Id[],
	fixed: ReadonlySet<string> = new Set()
) {
	if (setIds.length === 0) {
		return new Map<string, RewardView[]>();
	}
	const rows = await ChallengeSetRewardModel.find(
		{ setId: { $in: setIds } },
		{ itemId: 1, quantity: 1, setId: 1 }
	).lean();
	return rewardViews(await rowsShown(rows, "setId", fixed), "setId");
}

/** Public display info for users, keyed by user id. */
export async function userViews(
	userIds: (Id | string | null | undefined)[]
): Promise<Map<string, UserView>> {
	const cards = await loadProfileCards(userIds);
	return new Map(
		[...cards].map(([id, p]) => [
			id,
			{
				avatar: p.avatar,
				name: p.name,
				nameColor: p.nameColor,
				steamId: p.steamId,
				userId: id,
			},
		])
	);
}
