import type { PlayerRef } from "@hype/contracts/stats";
import type { ReactNode } from "react";

import { PlayerName } from "@/components/flair/player-name";
import { GuildTag } from "@/components/guilds/guild-tag";
import { WornTitle } from "@/components/name-tags/worn-title";
import { PlayerLevel, PlayerRole } from "@/components/player/player-level";
import { PlayerPicture } from "@/components/player/player-picture";
import { ContributorBadge } from "@/components/social/contributor-badge";
import { PlayerLink } from "@/components/social/profile-hover";

/**
 * Avatar, guild tag, coloured name (adjusted for contrast) and the badges,
 * linking to the profile. `showLevel` is off in a table with a level column of
 * its own.
 *
 * The name comes first (#766, #1669): it takes the room it needs, and the
 * badges after it stand in what is left. One that does not fit is left out
 * whole (it wraps to a hidden second line), the worn title first, then the
 * level, the Contributor mark and the role's symbol (#1502). Only then is the
 * name cut. On a phone the guild tag keeps only its emblem.
 *
 * `picture` stands in the place of the avatar (the drawn head of a wanted
 * player, #52).
 */
export function PlayerCell({
	picture,
	player,
	showLevel = true,
}: {
	picture?: ReactNode;
	player: PlayerRef;
	showLevel?: boolean;
}) {
	return (
		<PlayerLink
			className="flex min-w-0 items-center gap-2 hover:underline"
			steamId={player.steamId}
		>
			{picture ?? <PlayerPicture className="size-6" player={player} />}
			<GuildTag compact guild={player.guild} link={false} />
			<PlayerName
				birthday={player.birthday}
				className="min-w-0 truncate font-medium"
				flair={player.flair}
				nameColor={player.nameColor}
				steamId={player.steamId}
				tags={player.tags}
				title={null}
			>
				{player.name}
			</PlayerName>
			<span className="flex h-6 min-w-0 shrink-[99999] flex-wrap items-center gap-x-2 overflow-hidden">
				{/* Nothing wide, first on the line: the first thing on a line never
				    wraps, so with this one every badge can. */}
				<span aria-hidden className="-me-2 h-6 w-0" />
				<PlayerRole steamId={player.steamId} />
				<ContributorBadge contributor={player.contributor} />
				{showLevel ? (
					<PlayerLevel marks={false} steamId={player.steamId} symbol={false} />
				) : null}
				<WornTitle title={player.title} />
			</span>
		</PlayerLink>
	);
}

/** Steam-linked name for MvM rows (players without a site profile). */
export function SteamName({
	name,
	steamId,
}: {
	name: string;
	steamId: string;
}) {
	return (
		<a
			className="truncate font-medium hover:underline"
			href={`https://steamcommunity.com/profiles/${encodeURIComponent(steamId)}`}
			rel="noopener noreferrer nofollow"
			target="_blank"
		>
			{name}
		</a>
	);
}
