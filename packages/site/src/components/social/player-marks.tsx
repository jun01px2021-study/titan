import type { PlayerMarkFields } from "@hype/contracts/player-marks";

import { GuildTag } from "@/components/guilds/guild-tag";
import { ContributorBadge } from "./contributor-badge";

/**
 * The marks beside a player's name (#766): the Contributor mark and the guild
 * tag with the guild's emblem, from the shared player reference (the server
 * sends the guild only while guilds are on). The guild tag opens the guild in
 * the same tab unless `link` is false (inside another link); on phones it
 * keeps only its emblem so the name row stays on one line. Renders nothing
 * for a player with neither.
 */
export function PlayerMarks({
	link = true,
	player,
}: {
	link?: boolean;
	player: PlayerMarkFields;
}) {
	if (!(player.contributor || player.guild)) {
		return null;
	}
	return (
		<>
			<ContributorBadge contributor={player.contributor} />
			<GuildTag compact guild={player.guild} link={link} />
		</>
	);
}
