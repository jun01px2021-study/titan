"use client";

import { plainPlayerName } from "@hype/contracts/colour-codes";
import { cn } from "@hype/ui/lib/utils";
import Link from "next/link";
import { AuthorAvatar, AuthorLine } from "./author";
import { HeadlineText } from "./headline-text";
import { BotAvatar, BotTag } from "./news/bot-mark";
import { postHref } from "./post-href";
import { PreviewText, PreviewThumb } from "./post-preview";
import { SystemIcon } from "./system-icon";
import { TimeAgo } from "./time-ago";
import type { FeedPost } from "./types";

const BOX = "rounded-2xl bg-tint px-3 py-2.5";

/** Whose post it is, in words. */
const writerOf = (post: FeedPost): string =>
	post.news?.bot.name ||
	plainPlayerName(post.author?.name) ||
	post.event?.title ||
	"Titan";

/** One small line: the picture and name of a player, a news bot or the site. */
function QuotedHead({ post }: { post: FeedPost }) {
	const { author, event, news } = post;
	let who = (
		<>
			<SystemIcon
				className="size-5 shrink-0 text-brand-text"
				name={event?.icon ?? "newspaper"}
			/>
			<span className="truncate font-medium text-foreground text-sm">
				<HeadlineText kind={post.kind}>{event?.title ?? "Titan"}</HeadlineText>
			</span>
		</>
	);
	if (news) {
		who = (
			<>
				<BotAvatar bot={news.bot} size="sm" />
				<span className="truncate font-medium text-foreground text-sm">
					{news.bot.name}
				</span>
				<BotTag />
			</>
		);
	} else if (author && !event) {
		who = (
			<>
				<AuthorAvatar author={author} size="sm" />
				<AuthorLine
					author={author}
					className="text-foreground"
					showLevel={false}
					stacked
				/>
			</>
		);
	}
	return (
		<div className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs">
			{who}
			<span aria-hidden="true">·</span>
			<TimeAgo className="shrink-0 whitespace-nowrap" date={post.createdAt} />
		</div>
	);
}

/**
 * The post a quote is about (#789), as a small card inside it: who wrote it,
 * its first lines and a thumbnail, the whole of it one link to that post.
 * `post` is null when the reader can't open it any more: the card then says
 * only that. `still`: in the composer, where it leads nowhere.
 */
export function QuotedPost({
	className,
	post,
	still = false,
}: {
	className?: string;
	post: FeedPost | null;
	still?: boolean;
}) {
	if (!post) {
		return (
			<p
				className={cn(BOX, "text-muted-foreground text-sm", className)}
				data-quoted-post="gone"
			>
				This post is not available.
			</p>
		);
	}
	const writer = writerOf(post);
	return (
		<div
			className={cn(
				BOX,
				"relative",
				still ? "" : "transition-colors hover:bg-tint-strong",
				className
			)}
			data-quoted-post=""
		>
			{still ? (
				<p className="sr-only">You are quoting a post by {writer}.</p>
			) : (
				<Link
					aria-label={`Quoted post by ${writer}`}
					className="absolute inset-0 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
					href={postHref(post.id)}
				/>
			)}
			{/* The card is one link: what is in it takes no presses of its own. */}
			<div className="pointer-events-none" inert={still}>
				<QuotedHead post={post} />
				<div className="mt-1 flex gap-3">
					<PreviewText className="min-w-0 flex-1" post={post} />
					<PreviewThumb post={post} />
				</div>
			</div>
		</div>
	);
}
