"use client";

import { MessageCircleIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";

import { RollingNumber } from "@/components/core/micro/rolling-number";
import { AuthorAvatar, AuthorLine } from "@/components/social/author";
import { CommentItem } from "@/components/social/comment-item";
import { HeadlineText } from "@/components/social/headline-text";
import {
	compactOrNothing,
	fullOrNothing,
	LikeButton,
} from "@/components/social/like-button";
import { BotAvatar, BotLine } from "@/components/social/news/bot-mark";
import { commentHref } from "@/components/social/post-href";
import { PreviewText, PreviewThumb } from "@/components/social/post-preview";
import { PlayerLink } from "@/components/social/profile-hover";
import { isRowTap } from "@/components/social/row-tap";
import { SystemIcon } from "@/components/social/system-icon";
import { TimeAgo } from "@/components/social/time-ago";
import type { FeedComment, FeedPost } from "@/components/social/types";
import { postCounts, useLiveCounts } from "@/components/social/use-live-counts";

/** One row of a profile's Replies tab (#965). */
export interface ProfileReply {
	post: FeedPost;
	reply: FeedComment;
}

/** The parent post's picture: the player, the news bot or the system mark. */
function ParentAvatar({ post }: { post: FeedPost }) {
	if (post.news) {
		return <BotAvatar bot={post.news.bot} className="size-10 rounded-lg" />;
	}
	if (post.author) {
		return (
			<PlayerLink aria-label={post.author.name} steamId={post.author.steamId}>
				<AuthorAvatar author={post.author} size="lg" />
			</PlayerLink>
		);
	}
	return (
		<span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand/15">
			<SystemIcon
				className="size-5 text-brand-text"
				name={post.event?.icon ?? "newspaper"}
			/>
		</span>
	);
}

function ParentHeading({ post }: { post: FeedPost }) {
	if (post.news) {
		return <BotLine bot={post.news.bot} />;
	}
	if (post.author) {
		return <AuthorLine author={post.author} levelClassName="max-sm:hidden" />;
	}
	return (
		<span className="truncate font-medium text-sm">
			<HeadlineText kind={post.kind}>
				{post.event?.title ?? "Titan"}
			</HeadlineText>
		</span>
	);
}

/**
 * The post replied to, in short form: who wrote it, its first lines and a
 * thumbnail, with its likes and replies. A thread line runs from its picture
 * down to the reply's.
 */
function ParentPost({ href, post }: { href: Route; post: FeedPost }) {
	const { counts, liked, row } = useLiveCounts<HTMLDivElement>(
		postCounts(post)
	);
	const replies = counts?.commentCount ?? post.commentCount;
	return (
		<div className="flex gap-3 px-4 pt-3">
			<div className="flex shrink-0 flex-col items-center">
				<ParentAvatar post={post} />
				<span
					aria-hidden="true"
					className="mt-1.5 -mb-2 w-0.5 flex-1 rounded-full bg-foreground/15"
				/>
			</div>
			<div className="min-w-0 flex-1">
				<div className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs">
					<ParentHeading post={post} />
					<span aria-hidden="true">·</span>
					<TimeAgo
						className="shrink-0 whitespace-nowrap"
						date={post.createdAt}
					/>
				</div>
				<Link className="mt-0.5 flex gap-3" href={href}>
					<div className="min-w-0 flex-1">
						<PreviewText post={post} />
					</div>
					<PreviewThumb post={post} />
				</Link>
				<div
					className="mt-1 -ml-2 flex items-center gap-1 text-muted-foreground"
					ref={row}
				>
					<LikeButton
						endpoint={`/api/social/posts/${post.id}/like`}
						initialCount={counts?.likeCount ?? post.likeCount}
						initialLiked={post.liked}
						onSaved={liked}
					/>
					<Link
						aria-label={replies === 1 ? "1 reply" : `${replies} replies`}
						className="inline-flex h-6 items-center gap-1 rounded-md px-2 text-xs hover:bg-muted hover:text-foreground"
						href={href}
					>
						<MessageCircleIcon className="size-3.5" strokeWidth={2.5} />
						<RollingNumber
							className="tabular-nums"
							format={compactOrNothing}
							full={fullOrNothing}
							value={replies}
						/>
					</Link>
				</div>
			</div>
		</div>
	);
}

const noop = () => undefined;

/**
 * The parent post above the player's reply, joined by a thread line, like
 * X's Replies tab. A tap anywhere else on the row opens the reply's page;
 * links, buttons and the reply's menu keep their own.
 */
export function ProfileReplyItem({
	item,
	onDeleted,
	viewerId,
}: {
	item: ProfileReply;
	onDeleted: () => void;
	viewerId: string | null;
}) {
	const router = useRouter();
	const { post, reply } = item;
	// The reply's own page: the post and what it answers are above it (#1416).
	const href = commentHref(reply.id);
	const open = (e: MouseEvent<HTMLElement>) => {
		// The reply's own row opens it by itself.
		const onReply = (e.target as Element).closest("[data-comment]");
		if (isRowTap(e) && !onReply) {
			router.push(href);
		}
	};
	return (
		// biome-ignore lint/a11y/useKeyWithClickEvents: the row's links reach the thread by keyboard
		// biome-ignore lint/a11y/noNoninteractiveElementInteractions: a tap on the row is a shortcut to its links
		<li
			className="cursor-pointer border-b transition-colors last:border-b-0 hover:bg-muted/30 [&_[data-comment]]:hover:bg-transparent"
			data-profile-reply=""
			onClick={open}
		>
			<ParentPost href={href} post={post} />
			<ul>
				<CommentItem
					canReply={false}
					comment={reply}
					key={`${reply.liked}:${reply.likeCount}`}
					layout="page"
					onDeleted={onDeleted}
					onReply={noop}
					postAuthor={post.author}
					viewerIsPostAuthor={Boolean(
						viewerId && post.author && post.author.id === viewerId
					)}
				/>
			</ul>
		</li>
	);
}
