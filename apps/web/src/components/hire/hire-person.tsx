"use client";

import type { HirePlayer } from "@hype/contracts/hire";
import type { ReactNode } from "react";

import { PlayerName } from "@/components/flair/player-name";
import { PlayerLevel } from "@/components/player/player-level";
import { PlayerPicture } from "@/components/player/player-picture";
import { PlayerLink } from "@/components/social/profile-hover";

/** One side of a deal: picture, name, level and a line under it. */
export function HirePerson({
	player,
	sub,
}: {
	player: HirePlayer;
	sub?: ReactNode;
}) {
	return (
		<div className="flex min-w-0 items-center gap-3">
			<PlayerPicture className="size-9" player={player} />
			<div className="min-w-0">
				<div className="flex min-w-0 items-center gap-2">
					<PlayerLink
						className="inline-flex min-w-0 items-center gap-2 hover:underline"
						steamId={player.steamId}
					>
						<PlayerName
							className="truncate font-medium text-sm"
							steamId={player.steamId}
						>
							{player.name}
						</PlayerName>
					</PlayerLink>
					<PlayerLevel brief steamId={player.steamId} />
				</div>
				{sub ? <p className="text-muted-foreground text-xs">{sub}</p> : null}
			</div>
		</div>
	);
}
