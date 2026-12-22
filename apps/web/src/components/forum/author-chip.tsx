import { roleMarkOf } from "@hype/contracts/role-marks";
import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PlayerName } from "@/components/flair/player-name";
import { WornTitle } from "@/components/name-tags/worn-title";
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

/** The link to a player's profile, around their picture and name. */
function AuthorLink({
	author,
	children,
	className,
}: {
	author: ForumAuthor;
	children: ReactNode;
	className?: string;
}) {
	const linkClass = cn(
		"inline-flex min-w-0 items-center gap-1.5 hover:underline",
		className
	);
	return author.steamId ? (
		<PlayerLink className={linkClass} steamId={author.steamId}>
			{children}
		</PlayerLink>
	) : (
		<Link className={linkClass} href={profileHref(author)} prefetch={false}>
			{children}
		</Link>
	);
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
	const chip = (
		<AuthorLink author={author} className={className}>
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
				title={author.title}
			>
				{author.name}
			</PlayerName>
			<RoleBadge badge={author.badge} />
			<PlayerLevel steamId={author.steamId} />
		</AuthorLink>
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

/**
 * Who wrote a reply and when, in one row (#1415). On phones the row takes two
 * lines, as on a post's comments: the name and the time, then the title and
 * the marks. So a long title or many marks never push the name out of sight.
 */
export function AuthorRow({
	author,
	mark,
	time,
}: {
	author: ForumAuthor;
	/** One more mark after theirs ("Author" on the thread writer's replies). */
	mark?: ReactNode;
	time: ReactNode;
}) {
	return (
		<div className="flex min-w-0 flex-1 items-center gap-x-1.5 max-sm:flex-wrap">
			{/* No basis on phones: the name never wraps, it fills what is left. */}
			<AuthorLink
				author={author}
				className="max-sm:max-w-max max-sm:grow max-sm:basis-0"
			>
				<AuthorAvatar author={author} />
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
			</AuthorLink>
			<span className="flex shrink-0 items-center gap-1.5 empty:hidden max-sm:order-2 max-sm:max-w-full max-sm:flex-wrap">
				<WornTitle className="max-sm:ms-0" title={author.title} />
				<RoleBadge badge={author.badge} />
				<PlayerLevel steamId={author.steamId} />
				<PlayerMarks player={author} />
				{mark}
			</span>
			<span className="shrink-0 whitespace-nowrap text-muted-foreground">
				{time}
			</span>
			<span
				aria-hidden="true"
				className="hidden max-sm:order-1 max-sm:block max-sm:basis-full"
			/>
		</div>
	);
}
