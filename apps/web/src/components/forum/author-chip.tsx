import { roleMarkOf } from "@hype/contracts/role-marks";
import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import Link from "next/link";
import { PlayerName } from "@/components/flair/player-name";
import { PlayerLevel } from "@/components/player/player-level";
import { PlayerPicture } from "@/components/player/player-picture";
import { PlayerMarks } from "@/components/social/player-marks";
import { PlayerLink } from "@/components/social/profile-hover";
import { RoleMark } from "@/components/social/role-mark";
import type { ForumAuthor, ForumBadge } from "./types";

const HEX_RE = /^[0-9a-f]{3,8}$/i;

/** Safe CSS colour from a legacy hex value (without '#'). */
export const hexColor = (hex: string | null | undefined) =>
	hex && HEX_RE.test(hex) ? `#${hex}` : undefined;

/** Staff / Titan+ mark (#767): the role's symbol, its name in the tooltip. */
export function RoleBadge({ badge }: { badge: ForumBadge | null }) {
	return badge ? <RoleMark kind={roleMarkOf(badge)} /> : null;
}

export const profileHref = (author: Pick<ForumAuthor, "steamId" | "id">) =>
	`/profiles/${author.steamId || author.id}` as Route;

export function AuthorAvatar({
	author,
	className,
}: {
	author: ForumAuthor;
	className?: string;
}) {
	return <PlayerPicture className={cn("size-5", className)} player={author} />;
}

export function AuthorChip({
	author,
	size = "sm",
	className,
}: {
	author: ForumAuthor;
	size?: "sm" | "md";
	className?: string;
}) {
	const chipClass = cn(
		"inline-flex min-w-0 items-center gap-1.5 hover:underline",
		className
	);
	const face = (
		<>
			<AuthorAvatar
				author={author}
				className={size === "md" ? "size-8" : "size-5"}
			/>
			<PlayerName
				birthday={author.birthday}
				className="truncate font-medium text-sm"
				flair={author.flair}
				nameColor={author.nameColor}
				steamId={author.steamId}
				tags={author.tags}
			>
				{author.name}
			</PlayerName>
			<RoleBadge badge={author.badge} />
			<PlayerLevel steamId={author.steamId} />
		</>
	);
	const chip = author.steamId ? (
		<PlayerLink className={chipClass} steamId={author.steamId}>
			{face}
		</PlayerLink>
	) : (
		<Link className={chipClass} href={profileHref(author)} prefetch={false}>
			{face}
		</Link>
	);
	if (!(author.contributor || author.guild)) {
		return chip;
	}
	// The Contributor mark and the guild tag (#766) sit after the chip, not in
	// it: the guild tag is a link of its own.
	return (
		<span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
			{chip}
			<PlayerMarks player={author} />
		</span>
	);
}
