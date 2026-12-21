import type { PlayerRef } from "@hype/contracts/stats";
import { PlayerName } from "@/components/flair/player-name";
import { GuildTag } from "@/components/guilds/guild-tag";
import { PlayerLevel } from "@/components/player/player-level";
import { PlayerPicture } from "@/components/player/player-picture";
import { ContributorBadge } from "@/components/social/contributor-badge";
import { PlayerLink } from "@/components/social/profile-hover";

/**
 * Avatar, coloured name (adjusted for contrast) and level, linking to the
 * profile. `showLevel` is off in a table with a level column of its own.
 */
export function PlayerCell({
	player,
	showLevel = true,
}: {
	player: PlayerRef;
	showLevel?: boolean;
}) {
	return (
		<PlayerLink
			className="flex min-w-0 items-center gap-2 hover:underline"
			steamId={player.steamId}
		>
			<PlayerPicture className="size-6" player={player} />
			<GuildTag guild={player.guild} link={false} />
			<PlayerName
				birthday={player.birthday}
				className="truncate font-medium"
				flair={player.flair}
				nameColor={player.nameColor}
				steamId={player.steamId}
				tags={player.tags}
				title={player.title}
			>
				{player.name}
			</PlayerName>
			<ContributorBadge contributor={player.contributor} />
			{showLevel ? <PlayerLevel steamId={player.steamId} /> : null}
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
