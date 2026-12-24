"use client";

import type { FlairLoadout } from "@hype/contracts/flair-catalog";
import type { ThemeLook } from "@hype/contracts/theme-look";
import { Button } from "@hype/ui/components/button";

import { PlayerName } from "@/components/flair/player-name";
import { PlayerPicture } from "@/components/player/player-picture";
import { PlayerCard } from "@/components/social/player-card";
import { ProfileHoverBody } from "@/components/social/profile-hover-body";

import { type PreviewPlayer, wearingLook } from "./preview-profile";

/** The card of a visitor who has no profile here. */
function SampleCard({
	flair,
	player,
}: {
	flair: FlairLoadout;
	player: PreviewPlayer;
}) {
	return (
		<PlayerCard
			avatar={
				<PlayerPicture
					className="size-20"
					context="profile"
					player={{ ...player, flair }}
				/>
			}
			flair={flair}
			own
			steamId={player.steamId}
		>
			<p className="theme-name mt-2 truncate font-semibold text-lg">
				<PlayerName
					context="profile"
					flair={flair}
					nameColor={player.nameColor}
					steamId={player.steamId}
				>
					{player.name}
				</PlayerName>
			</p>
			<p className="mt-2 text-muted-foreground text-xs">
				This card opens when somebody points at your name.
			</p>
			<Button className="mt-3 w-full" size="sm" variant="secondary">
				View profile
			</Button>
		</PlayerCard>
	);
}

/** The card a player sees at the member's name, in the look being made. */
export function PreviewPopover({
	flair,
	look,
	player,
}: {
	flair: FlairLoadout;
	look: ThemeLook;
	player: PreviewPlayer;
}) {
	const worn = wearingLook(flair, look);
	return (
		<div className="flex min-h-dvh items-center justify-center p-4">
			{/* The same box as the popover's (profile-hover.tsx). */}
			<div className="w-80 overflow-hidden rounded-2xl bg-popover text-popover-foreground text-sm shadow-lg">
				{player.steamId ? (
					<ProfileHoverBody flair={worn} steamId={player.steamId} />
				) : (
					<SampleCard flair={worn} player={player} />
				)}
			</div>
		</div>
	);
}
