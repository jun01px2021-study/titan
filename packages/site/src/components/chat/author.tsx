import type { ChatAuthor } from "@hype/contracts/chat";
import { isDiscordAuthor } from "@hype/contracts/chat-discord";
import { cn } from "@hype/ui/lib/utils";
import { PlayerName } from "@/components/flair/player-name";
import { PlayerPicture } from "@/components/player/player-picture";
import { CareerLevelChip } from "@/components/rebirth/career-level-chip";
import { PlayerLink } from "@/components/social/profile-hover";

/** Public profile URL of a player (social package route). */
export const profileHref = (steamId: string) => `/u/${steamId}`;

export function AuthorAvatar({
	author,
	size = "default",
	className,
}: {
	author: Pick<ChatAuthor, "avatar" | "name"> &
		Partial<Pick<ChatAuthor, "flair" | "steamId">>;
	size?: "default" | "sm" | "lg";
	className?: string;
}) {
	// Someone writing from Discord is no player: nothing to look up for them.
	const player = isDiscordAuthor(author.steamId ?? "")
		? { ...author, flair: null, steamId: null }
		: author;
	return <PlayerPicture className={className} player={player} size={size} />;
}

/** The author's career level: our own badge with the number beside it. */
export function LevelPill({ author }: { author: ChatAuthor }) {
	return <CareerLevelChip level={author.level} rebirths={author.rebirths} />;
}

/**
 * Linked player name in their site name colour. Someone writing from Discord
 * who is not shown as a player: a plain name, their username beside it (#2003).
 */
export function AuthorName({
	author,
	className,
}: {
	author: ChatAuthor;
	className?: string;
}) {
	if (isDiscordAuthor(author.steamId)) {
		return (
			<span className={cn("font-medium", className)}>
				{author.name}
				{author.discordUsername ? (
					<span className="font-normal text-[11px] text-muted-foreground">
						{" "}
						@{author.discordUsername}
					</span>
				) : null}
			</span>
		);
	}
	return (
		<PlayerLink
			className={cn("font-medium hover:underline", className)}
			steamId={author.steamId}
		>
			<PlayerName
				birthday={author.birthday}
				flair={author.flair}
				nameColor={author.nameColor}
				rainbow={author.rainbowName}
				steamId={author.steamId}
				tags={author.tags}
				title={author.title}
			>
				{author.name}
			</PlayerName>
		</PlayerLink>
	);
}
