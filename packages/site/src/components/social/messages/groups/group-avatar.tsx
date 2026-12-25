import { cn } from "@hype/ui/lib/utils";

import { GuildEmblem } from "@/components/guilds/emblem";

import type { ChatCard } from "./group-queries";
import { initials } from "./group-text";

/** A chat's picture: the guild's emblem, the group's own one or its letters. */
export function GroupAvatar({
	chat: { guild, name, picture },
	className = "size-11",
}: {
	chat: Pick<ChatCard, "guild" | "name" | "picture">;
	className?: string;
}) {
	if (guild) {
		return (
			<GuildEmblem
				className={cn("shrink-0", className)}
				color={guild.color}
				emblem={guild.emblem}
			/>
		);
	}
	if (picture) {
		return (
			// biome-ignore lint/performance/noImgElement: a player's upload, served from the media storage
			<img
				alt=""
				className={cn("shrink-0 rounded-full bg-tint object-cover", className)}
				height={64}
				src={picture}
				width={64}
			/>
		);
	}
	return (
		<span
			aria-hidden="true"
			className={cn(
				"grid shrink-0 place-items-center rounded-full bg-tint-strong font-bold text-sm",
				className
			)}
		>
			{initials(name)}
		</span>
	);
}
