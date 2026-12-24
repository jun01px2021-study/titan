import type { ChatAuthor, ChatBadge } from "@hype/contracts/chat";
import { isDiscordAuthor } from "@hype/contracts/chat-discord";
import { roleMarkOf } from "@hype/contracts/role-marks";
import { cn } from "@hype/ui/lib/utils";
import { PlayerName } from "@/components/flair/player-name";
import { PlayerPicture } from "@/components/player/player-picture";
import { CareerLevelChip } from "@/components/rebirth/career-level-chip";
import { PlayerLink } from "@/components/social/profile-hover";
import { RoleMark } from "@/components/social/role-mark";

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

/** Staff / Titan+ mark (#767): the role's symbol, its name in the tooltip. */
export function RoleBadge({ badge }: { badge: ChatBadge }) {
	return badge ? <RoleMark kind={roleMarkOf(badge)} /> : null;
}

/** The author's career level: our own badge with the number beside it. */
export function LevelPill({ author }: { author: ChatAuthor }) {
	return <CareerLevelChip level={author.level} rebirths={author.rebirths} />;
}

/** Linked player name in their site name colour; a plain name from Discord. */
export function AuthorName({
	author,
	className,
}: {
	author: ChatAuthor;
	className?: string;
}) {
	if (isDiscordAuthor(author.steamId)) {
		return <span className={cn("font-medium", className)}>{author.name}</span>;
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
