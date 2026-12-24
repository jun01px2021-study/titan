"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";

import type { RewardTile } from "../reward-tile";
import type { UserChip } from "../user-chip";

/*
 * The reward pictures and the player chip bring the item preview card and the
 * avatar effects with them. They are in the first HTML; their code comes after
 * the page's first load, which has a size limit (titan#966). Each one's place
 * keeps its size meanwhile, so a jump to a campaign lands right.
 */
const Tile = dynamic(() => import("../reward-tile").then((m) => m.RewardTile));
const Chip = dynamic(() => import("../user-chip").then((m) => m.UserChip));

/** A reward's tile, 48 px unless told otherwise. */
export function LaterRewardTile({
	size = 48,
	...props
}: ComponentProps<typeof RewardTile>) {
	return (
		<span
			className="inline-flex shrink-0"
			style={{ minHeight: size, minWidth: size }}
		>
			<Tile size={size} {...props} />
		</span>
	);
}

/** Avatar, name and level of a player. */
export function LaterUserChip(props: ComponentProps<typeof UserChip>) {
	return (
		<span className="inline-flex min-h-6 min-w-0">
			<Chip {...props} />
		</span>
	);
}
