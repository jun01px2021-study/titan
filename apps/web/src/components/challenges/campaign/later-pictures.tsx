"use client";

import dynamic from "next/dynamic";
import { type ComponentProps, Suspense } from "react";

import type { UserChip } from "@/components/core/user-chip";

import type { RewardTile } from "../reward-tile";

/*
 * The reward pictures and the player chip bring the item preview card and the
 * avatar effects with them. They are in the first HTML; their code comes after
 * the page's first load, which has a size limit (titan#966). Each one's place
 * keeps its size meanwhile, so a jump to a campaign lands right, and has a
 * boundary: without one React hides the whole list until the code is there,
 * and the page is thrown back to its top (titan#2081).
 */
const Tile = dynamic(() => import("../reward-tile").then((m) => m.RewardTile));
const Chip = dynamic(() =>
	import("@/components/core/user-chip").then((m) => m.UserChip)
);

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
			<Suspense>
				<Tile size={size} {...props} />
			</Suspense>
		</span>
	);
}

/** Avatar, name and level of a player. */
export function LaterUserChip(props: ComponentProps<typeof UserChip>) {
	return (
		<span className="inline-flex min-h-7 min-w-0">
			<Suspense>
				<Chip {...props} />
			</Suspense>
		</span>
	);
}
