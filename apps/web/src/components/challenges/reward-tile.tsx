"use client";

import { plainText } from "@hype/contracts/colour-codes";

import { ItemTile } from "@/components/items/item-tile";

import { isAmount, rewardBadge } from "./reward-badge";
import type { RewardView } from "./types";

export type RewardTileSize = 32 | 40 | 44 | 48 | 56;

/**
 * A reward's tile; it opens the item preview card (with how many it gives).
 * The x200 badge sits over its bottom right corner (titan#1538); the exact
 * number is in the tile's label. XP, Gems and Credits show none, as the words
 * beside the tile say the amount (titan#1553): set `amount` where no words
 * stand beside it.
 */
export function RewardTile({
	amount = false,
	reward,
	size = 48,
	tooltip,
}: {
	/** No words beside the tile: XP, Gems and Credits keep their number. */
	amount?: boolean;
	reward: RewardView;
	size?: RewardTileSize;
	/** False inside a link or a button (see ItemTile). */
	tooltip?: boolean;
}) {
	const badge = rewardBadge(reward, amount);
	// "3 copies" in the card is for items; Gems, XP and Credits are amounts.
	const copies = badge !== null && !isAmount(reward);
	return (
		<span className="relative inline-flex shrink-0">
			<ItemTile
				item={{ ...reward, count: copies ? reward.quantity : null }}
				label={plainText(reward.label)}
				size={size}
				tooltip={tooltip}
			/>
			{badge ? (
				<span
					aria-hidden="true"
					className="pointer-events-none absolute -right-1 -bottom-1 whitespace-nowrap rounded-full border bg-background px-1 font-semibold text-[10px] text-foreground tabular-nums leading-4"
				>
					{badge}
				</span>
			) : null}
		</span>
	);
}

/** Reward pictures without words, so each one carries its number. */
export function RewardList({
	rewards,
	empty = "There are no rewards.",
	size,
}: {
	empty?: string;
	rewards: RewardView[];
	size?: RewardTileSize;
}) {
	if (rewards.length === 0) {
		return <p className="text-muted-foreground text-xs">{empty}</p>;
	}
	return (
		<div className="flex flex-wrap gap-2.5">
			{rewards.map((r) => (
				<RewardTile
					amount
					key={`${r.itemId}:${r.quantity}`}
					reward={r}
					size={size}
				/>
			))}
		</div>
	);
}
