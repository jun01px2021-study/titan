"use client";

import type {
	ChatAuthor,
	ChatMessage,
	ChatPresence,
} from "@hype/contracts/chat";
import { isDiscordAuthor } from "@hype/contracts/chat-discord";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { Trash2Icon } from "lucide-react";
import type { ComponentProps } from "react";

import { RelativeTime } from "@/components/site/relative-time";
import { PlayerMarks } from "@/components/social/player-marks";
import { PlayerLink } from "@/components/social/profile-hover";
import { RoleMarks } from "@/components/social/role-mark";
import { formatDateTime } from "@/lib/format";

import { AuthorAvatar, AuthorName, LevelPill } from "./author";
import {
	type BubblePosition,
	type BubbleSide,
	bubblePosition,
	originText,
	presenceText,
} from "./message-groups";
import { MessageText } from "./message-text";

/** The page's bubbles, or the mini chat's smaller ones. */
export type BubbleSize = "default" | "compact";

/**
 * Rounded 20 px; inside a group the corners on the avatar's side (left for
 * others, right for the viewer) tighten where bubbles meet.
 */
const CORNERS: Record<BubbleSide, Record<BubblePosition, string>> = {
	other: {
		first: "rounded-bl-md",
		last: "rounded-tl-md",
		middle: "rounded-l-md",
		single: "",
	},
	own: {
		first: "rounded-br-md",
		last: "rounded-tr-md",
		middle: "rounded-r-md",
		single: "",
	},
};

const SIZE = {
	compact: {
		avatar: "sm",
		bubble: "px-3 py-1.5 text-sm",
		column: "max-w-[85%]",
		indent: "pl-8",
	},
	default: {
		avatar: "default",
		bubble: "px-3.5 py-2 text-[15px]",
		column: "max-w-[75%]",
		indent: "pl-10",
	},
} as const;

function NameRow({
	author,
	first,
	showServer,
}: {
	author: ChatAuthor;
	first: ChatMessage;
	showServer: boolean;
}) {
	const origin = originText(first, showServer);
	return (
		<div className="mb-0.5 flex max-w-full flex-wrap items-center gap-1.5 px-1 text-xs">
			{/* On a phone the name and its marks keep one line (#766): a long name is
			    cut, and only the server's label may go below. */}
			<span className="contents max-sm:flex max-sm:min-w-0 max-sm:max-w-full max-sm:items-center max-sm:gap-1.5">
				<AuthorName
					author={author}
					className="font-semibold max-sm:min-w-0 max-sm:truncate"
				/>
				{isDiscordAuthor(author.steamId) ? null : <LevelPill author={author} />}
				<RoleMarks player={author} />
				<PlayerMarks player={author} />
			</span>
			{origin ? (
				<span className="rounded-full bg-tint px-2 py-0.5 text-muted-foreground">
					{origin}
				</span>
			) : null}
		</div>
	);
}

/**
 * The picture beside the last bubble. Decorative (the name links to the
 * profile): kept out of the log's spoken text (initials) and the Tab order,
 * but a pointer or long press still opens the profile card.
 */
function GroupPicture({
	author,
	size,
}: {
	author: ChatAuthor;
	size: ComponentProps<typeof AuthorAvatar>["size"];
}) {
	const picture = <AuthorAvatar author={author} size={size} />;
	return isDiscordAuthor(author.steamId) ? (
		<span aria-hidden="true" className="shrink-0">
			{picture}
		</span>
	) : (
		<PlayerLink
			aria-hidden="true"
			className="shrink-0"
			steamId={author.steamId}
			tabIndex={-1}
		>
			{picture}
		</PlayerLink>
	);
}

/**
 * One author's run of messages as X-style bubbles: the viewer's own on the
 * right in the accent, others on the left in a quiet fill with their avatar
 * beside the last bubble and their name, level and role above the first.
 * The time of the last message sits under the group.
 */
export function MessageGroup({
	author,
	side,
	msgs,
	showServer,
	canModerate,
	onDelete,
	emotes,
	size = "default",
}: {
	author: ChatAuthor;
	side: BubbleSide;
	msgs: ChatMessage[];
	showServer: boolean;
	canModerate: boolean;
	onDelete: (id: string) => void;
	emotes: Record<string, string>;
	size?: BubbleSize;
}) {
	const [first] = msgs;
	const last = msgs.at(-1);
	if (!(first && last)) {
		return null;
	}
	const own = side === "own";
	const s = SIZE[size];
	return (
		<div className={cn("flex flex-col", own ? "items-end" : "items-start")}>
			<div className="flex w-full items-end gap-2">
				{own ? null : <GroupPicture author={author} size={s.avatar} />}
				<div
					className={cn(
						"flex min-w-0 flex-col gap-0.5",
						s.column,
						own ? "ml-auto items-end" : "items-start"
					)}
				>
					{own ? null : (
						<NameRow author={author} first={first} showServer={showServer} />
					)}
					{msgs.map((m, i) => (
						<div
							className={cn(
								"group/msg flex max-w-full items-center gap-1",
								own && "flex-row-reverse"
							)}
							key={m.id}
						>
							<p
								className={cn(
									"min-w-0 whitespace-pre-wrap break-words rounded-[20px] leading-snug",
									s.bubble,
									CORNERS[side][bubblePosition(i, msgs.length)],
									own ? "bg-brand text-brand-foreground" : "bg-tint-strong"
								)}
								title={formatDateTime(m.createdAt)}
							>
								<span className="sr-only">{own ? "You" : author.name}: </span>
								<MessageText
									emotes={emotes}
									mentions={m.mentions}
									own={own}
									text={m.message}
								/>
							</p>
							{canModerate ? (
								<Button
									aria-label="Delete message"
									className="shrink-0 rounded-full text-muted-foreground opacity-0 pointer-coarse:opacity-100 focus-visible:opacity-100 group-hover/msg:opacity-100"
									onClick={() => onDelete(m.id)}
									size="icon-xs"
									variant="ghost"
								>
									<Trash2Icon />
								</Button>
							) : null}
						</div>
					))}
				</div>
			</div>
			<span aria-hidden="true" className={cn("mt-1 px-1", own ? "" : s.indent)}>
				<RelativeTime
					className="text-muted-foreground text-xs"
					date={last.createdAt}
					withTitle
				/>
			</span>
		</div>
	);
}

/**
 * "Name joined Server." as a small centred line; the name links to the
 * profile. Many at once are one line: "5 players joined Server."
 */
export function PresenceLine({ ev }: { ev: ChatPresence }) {
	const { author, count } = ev;
	return (
		<p
			className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-center text-muted-foreground text-xs"
			data-slot="presence-line"
		>
			{count ? (
				<span>{count} players</span>
			) : (
				<>
					<span aria-hidden="true">
						<AuthorAvatar author={author} className="size-4" size="sm" />
					</span>
					<PlayerLink
						className="font-medium text-foreground hover:underline"
						steamId={author.steamId}
						tapOpensCard
					>
						{author.name}
					</PlayerLink>
					<LevelPill author={author} />
				</>
			)}
			<span className="min-w-0 [overflow-wrap:anywhere]">
				{presenceText(ev)}.
			</span>
		</p>
	);
}

/**
 * Where the unread messages start: a blue rule across the timeline with
 * "New messages" in it. `data-unread-divider` lets the channel scroll to it.
 */
export function NewMessagesMarker() {
	return (
		<div
			className="flex items-center gap-2 font-semibold text-brand-text text-xs"
			data-unread-divider=""
		>
			<span aria-hidden="true" className="h-px flex-1 bg-brand" />
			New messages
			<span aria-hidden="true" className="h-px flex-1 bg-brand" />
		</div>
	);
}
