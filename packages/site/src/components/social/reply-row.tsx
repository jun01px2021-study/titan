import type { FlairLoadout } from "@hype/contracts/flair-catalog";
import type { NameTags } from "@hype/contracts/name-tags";
import type { ReactNode } from "react";

import { PlayerName } from "@/components/flair/player-name";
import { PlayerLevel } from "@/components/player/player-level";
import { Prose } from "@/components/site/prose";
import { PlayerLink } from "@/components/social/profile-hover";

import { AuthorAvatar } from "./author";
import { TimeAgo } from "./time-ago";

/** Who wrote a comment outside the feed: what every thread knows of them. */
export interface ReplyAuthor {
	avatar: string | null;
	birthday?: boolean;
	flair?: FlairLoadout | null;
	/** Fetched by SteamID when the thread does not send it. */
	level?: number | null;
	name: string;
	nameColor?: string | null;
	plus?: boolean;
	rebirths?: number | null;
	steamId: string | null;
	tags?: NameTags | null;
}

const UNKNOWN: ReplyAuthor = { avatar: null, name: "Unknown", steamId: null };

/**
 * One comment drawn as a reply on a post's page (comment-item.tsx): the
 * avatar, the name with its flair and level, "· 2h", the text, and the
 * thread's own controls on the right. For the threads that are not feed
 * posts: events, trades, Workshop and the like (#1365).
 */
export function ReplyRow({
	actions,
	author,
	badge,
	children,
	createdAt,
	edited = false,
	html,
	id,
}: {
	/** Buttons at the end of the name line (delete, report). */
	actions?: ReactNode;
	author: ReplyAuthor | null;
	/** A mark after the name, like the post author's badge on a reply. */
	badge?: ReactNode;
	/** Under the text, where a feed reply has its like and reply buttons. */
	children?: ReactNode;
	createdAt: string;
	edited?: boolean;
	/** The text, rendered and sanitised by the server. */
	html: string;
	id: string;
}) {
	const who = author ?? UNKNOWN;
	const name = who.steamId ? (
		<PlayerLink
			className="truncate font-medium text-sm hover:underline"
			steamId={who.steamId}
		>
			<PlayerName
				birthday={who.birthday}
				flair={who.flair}
				nameColor={who.nameColor}
				steamId={who.steamId}
				tags={who.tags}
			>
				{who.name}
			</PlayerName>
		</PlayerLink>
	) : (
		<span className="truncate font-medium text-sm">{who.name}</span>
	);
	return (
		<li
			className="relative flex scroll-mt-24 gap-3 rounded-2xl px-4 py-3 transition-colors target:bg-brand/10 hover:bg-muted/50"
			data-comment=""
			id={`comment-${id}`}
		>
			<AuthorAvatar
				author={{
					avatar: who.avatar ?? "",
					flair: who.flair,
					name: who.name,
					plus: who.plus ?? false,
					steamId: who.steamId ?? undefined,
				}}
			/>
			<div className="min-w-0 flex-1">
				<div className="flex items-center justify-between gap-2">
					<div className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs">
						{name}
						{who.steamId ? (
							<PlayerLevel
								className="shrink-0"
								level={who.level}
								rebirths={who.rebirths}
								steamId={who.steamId}
							/>
						) : null}
						{badge}
						<span className="flex shrink-0 items-center gap-1.5">
							<span aria-hidden="true">·</span>
							<TimeAgo
								className="shrink-0 whitespace-nowrap"
								date={createdAt}
							/>
							{edited ? <span>edited</span> : null}
						</span>
					</div>
					{actions ? (
						<div className="-my-1.5 flex shrink-0 items-center">{actions}</div>
					) : null}
				</div>
				<Prose className="mt-0.5 text-[15px]" html={html} />
				{children}
			</div>
		</li>
	);
}
