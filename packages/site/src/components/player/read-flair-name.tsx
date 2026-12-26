"use client";

import type { ComponentProps } from "react";

import { PlayerName } from "@/components/flair/player-name";
import { usePlayerLevel } from "./player-levels";

/**
 * PlayerName for a row whose data came without the player's flair: the name
 * style and nameplate are read by `steamId` together with the levels of the
 * page (player-levels.ts), never in a request of their own. `flair` null means
 * the player wears nothing; left out, it is read.
 */
export function ReadFlairName({
	flair,
	steamId,
	...props
}: ComponentProps<typeof PlayerName>) {
	const read = usePlayerLevel(flair === undefined ? steamId : null);
	return (
		<PlayerName
			{...props}
			flair={flair === undefined ? read?.flair : flair}
			steamId={steamId}
		/>
	);
}
