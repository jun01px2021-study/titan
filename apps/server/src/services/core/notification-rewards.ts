// The rewards a notification paid (#1779), so the site shows them as pictures
// and amounts instead of a long sentence. The sender stores them with
// `rewardPayload`; the feed adds each item's picture and rarity as it is now.
import type {
	NotificationReward,
	NotificationRewards,
} from "@hype/contracts/core";
import { StoreItemModel } from "@hype/db";
import { isObjectIdString } from "@hype/db/lib/text";
import { z } from "zod";

const storedReward = z.object({
	amount: z.number().int().nullable(),
	currency: z.enum(["credits", "gems"]).nullable(),
	itemId: z.string().refine(isObjectIdString).nullable(),
	name: z.string(),
});
type StoredReward = z.infer<typeof storedReward>;

const storedPayload = z.object({
	rewards: z.array(storedReward).min(1),
	rewardText: z.string(),
});

/**
 * The payload of a notification that paid `rewards`, best first. `text` is
 * its message without the list; the message itself keeps the list, for push
 * and for the search.
 */
export const rewardPayload = (
	rewards: StoredReward[],
	text: string
): z.infer<typeof storedPayload> => ({ rewards, rewardText: text });

interface RewardRow {
	_id: unknown;
	payload?: unknown;
}

/**
 * The rewards of a page of notifications, by notification id. Reads the items
 * all at once, and nothing when no row paid any.
 */
export async function loadNotificationRewards(
	rows: readonly RewardRow[]
): Promise<Map<string, NotificationRewards>> {
	const paid = rows.flatMap((row) => {
		const stored = storedPayload.safeParse(row.payload);
		return stored.success ? [{ id: String(row._id), ...stored.data }] : [];
	});
	const itemIds = new Set(
		paid.flatMap((row) => row.rewards.flatMap((r) => r.itemId ?? []))
	);
	const items =
		itemIds.size > 0
			? await StoreItemModel.find(
					{ _id: { $in: [...itemIds] } },
					{ image: 1, quality: 1, type: 1 }
				).lean()
			: [];
	const byId = new Map(items.map((item) => [String(item._id), item]));
	const shown = (reward: StoredReward): NotificationReward => {
		const item = byId.get(reward.itemId ?? "");
		return {
			...reward,
			image: item?.image ?? null,
			quality: item?.quality ?? null,
			type: item?.type ?? null,
		};
	};
	return new Map(
		paid.map((row) => [
			row.id,
			{ items: row.rewards.map(shown), text: row.rewardText },
		])
	);
}
