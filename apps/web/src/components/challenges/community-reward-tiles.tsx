"use client";

import {
	type CommunityChests,
	type CommunityReward,
	communityRewardText,
} from "@hype/contracts/community-rewards";
import { chestText } from "@hype/contracts/season-rewards";

import { GemsIcon } from "@/components/core/currency-icon";
import { ItemTile } from "@/components/items/item-tile";

import type { CommunityChestItem, CommunityOverview } from "./types";

const TILE_PX = 56;

/** What the reward pictures need: the chest items, and the inspect window. */
export interface RewardArt {
	/** Missing from an older server: the words stand alone. */
	chests: CommunityOverview["chests"];
	/** Opens the item's inspect window. */
	onInspect: (itemId: string) => void;
}

function ChestTile({
	chest,
	item,
	onInspect,
}: {
	chest: CommunityChests;
	item: CommunityChestItem;
	onInspect: RewardArt["onInspect"];
}) {
	return (
		<ItemTile
			count={chest.count}
			item={item}
			label={`Inspect ${chestText(chest)}`}
			onClick={() => onInspect(item.itemId)}
			size={TILE_PX}
		/>
	);
}

/**
 * A community reward in pictures: the chests as the site's item tiles (hover
 * for the item card, click for the inspect window) and the gems with their
 * icon. The words beside it say how many gems, so the tile shows no number.
 */
export function CommunityRewardTiles({
	art,
	reward,
}: {
	art: RewardArt;
	reward: CommunityReward;
}) {
	const tiles = reward.chests.flatMap((chest) => {
		const item = art.chests?.[chest.tier];
		return item ? [{ chest, item }] : [];
	});
	if (tiles.length === 0 && reward.gems <= 0) {
		return null;
	}
	return (
		<div className="flex shrink-0 flex-wrap gap-2">
			{tiles.map(({ chest, item }) => (
				<ChestTile
					chest={chest}
					item={item}
					key={chest.tier}
					onInspect={art.onInspect}
				/>
			))}
			{reward.gems > 0 ? (
				<span
					aria-hidden="true"
					className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-tint"
					title={communityRewardText({ chests: [], gems: reward.gems })}
				>
					<GemsIcon className="size-6 scale-100" />
				</span>
			) : null}
		</div>
	);
}
