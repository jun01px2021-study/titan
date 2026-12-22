"use client";

import { plainPlayerName } from "@hype/contracts/colour-codes";
import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { lazy, type RefObject, useRef, useState } from "react";
import {
	hasFloatingComposer,
	requestComposerReply,
} from "@/components/composer/composer-events";
import { ActionsButton } from "@/components/core/actions-button";
import { preloadChunk, useOpenedOnce } from "@/components/core/lazy-dialog";
import { LazyMenu } from "@/components/core/lazy-menu";
import { CareerLevelChip } from "@/components/rebirth/career-level-chip";
import { SkeletonList } from "@/components/site/query-state";
import { PlayerLink } from "@/components/social/profile-hover";
import { scrollBehavior } from "@/lib/a11y";
import { AnnouncementBanner } from "./announcement";
import {
	type AnnouncementStyle,
	announcementStyle,
} from "./announcement-kinds";
import { AuthorAvatar, AuthorLine } from "./author";
import { DoubleTapLike } from "./double-tap-like";
import { EditedLabel } from "./edit-history";
import type { LikeControl } from "./like-button";
import { LinkCard } from "./link-card";
import { BotAvatarLink, BotLine } from "./news/bot-mark";
import { NewsClipping } from "./news/news-clipping";
import { PostBody } from "./photo-stack/post-body";
import { PostActionRow } from "./post-action-row";
import { POST_COMMENTS_ID, postHref } from "./post-href";
import { FeedPostBody } from "./post-photos";
import { SystemIcon } from "./system-icon";
import { TimeAgo } from "./time-ago";
import type { FeedPost } from "./types";

export { postHref } from "./post-href";

const POST_ACTIONS = "Post actions";

/*
 * The post's menu (with its confirm and report dialogs) and the comment
 * thread are chunks of their own: neither shows until it is opened.
 */
const loadMenu = () => import("./post-menu");
const PostMenu = lazy(() => loadMenu().then((m) => ({ default: m.PostMenu })));
const preloadMenu = preloadChunk(loadMenu);

/** Stands in for the comment thread while its chunk loads (as its own loading state). */
function CommentsLoading() {
	return (
		<div className="space-y-2 py-2">
			<SkeletonList className="h-10" count={2} />
		</div>
	);
}

const Comments = dynamic(() => import("./comments").then((m) => m.Comments), {
	loading: CommentsLoading,
	ssr: false,
});

const loadSheet = () => import("./comments-sheet");
const CommentsSheet = dynamic(() => loadSheet().then((m) => m.CommentsSheet), {
	ssr: false,
});
const preloadSheet = preloadChunk(loadSheet);

/**
 * Phones and tablets (below `lg`) read comments in a bottom sheet, as the
 * Instagram and Threads apps do; desktops keep them open under the post.
 */
const PHONE = "(max-width: 1023.98px)";
const onPhone = () => window.matchMedia(PHONE).matches;

function PostAvatar({ post }: { post: FeedPost }) {
	const { event, author } = post;
	if (post.news) {
		return <BotAvatarLink bot={post.news.bot} />;
	}
	// System events without a person (or announcements) show an icon.
	if (event && !(author && event.icon !== "newspaper")) {
		return (
			<div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand/15">
				<SystemIcon className="size-5 text-brand-text" name={event.icon} />
			</div>
		);
	}
	if (!author) {
		return null;
	}
	return (
		<PlayerLink
			aria-label={plainPlayerName(author.name)}
			steamId={author.steamId}
		>
			<AuthorAvatar author={author} size="lg" />
		</PlayerLink>
	);
}

function PostHeading({ post }: { post: FeedPost }) {
	const { event, author } = post;
	if (post.news) {
		return <BotLine bot={post.news.bot} />;
	}
	if (event) {
		return (
			<Link
				className="block font-bold text-[15px] leading-5 hover:underline"
				href={event.href as Route}
			>
				{event.title}
			</Link>
		);
	}
	// On a phone the level sits on the line under the name (see PostCard).
	return author ? (
		<AuthorLine author={author} levelClassName="max-sm:hidden" />
	) : null;
}

/** When the post was made, linking to it, and whether it was edited. */
function PostWhen({ post }: { post: FeedPost }) {
	return (
		<>
			<Link className="hover:underline" href={postHref(post.id)}>
				<TimeAgo date={post.createdAt} />
			</Link>
			{post.editedAt && post.deleted === 0 ? (
				<span>
					· <EditedLabel date={post.editedAt} id={post.id} type="post" />
				</span>
			) : null}
		</>
	);
}

const DELETED_TEXT: Record<number, string> = {
	1: "The author has deleted this post.",
	2: "This post was deleted by an administrator.",
};

/**
 * Moves to the comments section of a post's own page and into its composer
 * (the floating one at the bottom of the page, when the page has it).
 */
function goToPageComments() {
	const section = document.querySelector<HTMLElement>(`#${POST_COMMENTS_ID}`);
	if (!section) {
		return;
	}
	section.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
	if (hasFloatingComposer()) {
		requestComposerReply();
		return;
	}
	section
		.querySelector<HTMLElement>("[data-comment-composer] [contenteditable]")
		?.focus({ preventScroll: true });
}

/** The shared action row (#800) under a post or an announcement. */
function PostActions({
	post,
	commentCount,
	commentsOpen,
	pageComments,
	onToggleComments,
	commentButton,
	likeControl,
}: {
	post: FeedPost;
	commentCount: number;
	commentsOpen: boolean;
	pageComments: boolean;
	onToggleComments: () => void;
	commentButton?: RefObject<HTMLButtonElement | null>;
	likeControl?: RefObject<LikeControl | null>;
}) {
	return (
		<PostActionRow
			className="mt-1"
			commentButton={commentButton}
			commentCount={commentCount}
			commentsOpen={pageComments ? undefined : commentsOpen}
			likeControl={likeControl}
			onComment={onToggleComments}
			onCommentPointerDown={pageComments ? undefined : preloadSheet}
			post={post}
		/>
	);
}

/** The comment thread opened inside the card. */
function InlineComments({
	post,
	onCountChange,
}: {
	post: FeedPost;
	onCountChange: (update: (n: number) => number) => void;
}) {
	return (
		<div className="mt-2">
			<Comments
				closed={post.kind === "patch"}
				onCountChange={(d) => onCountChange((n) => Math.max(0, n + d))}
				postAuthor={post.author}
				postId={post.id}
			/>
		</div>
	);
}

/** The post's time (a link to it) and its menu, top right of a card. */
function PostCorner({
	post,
	onDeleted,
	timeClassName,
}: {
	post: FeedPost;
	onDeleted?: (id: string) => void;
	timeClassName?: string;
}) {
	return (
		<div className="flex shrink-0 items-center gap-1 text-muted-foreground text-xs">
			<span className={cn("contents", timeClassName)}>
				<PostWhen post={post} />
			</span>
			<LazyMenu
				popup={<PostMenu onDeleted={onDeleted} post={post} />}
				preload={preloadMenu}
				trigger={<ActionsButton label={POST_ACTIONS} />}
			/>
		</div>
	);
}

interface PostCardProps {
	className?: string;
	defaultCommentsOpen?: boolean;
	onDeleted?: (id: string) => void;
	/**
	 * On the post's own page the comments are a section under the card: the
	 * button jumps there instead of opening them in the card. `count` is the
	 * section's live comment count.
	 */
	pageComments?: { count: number };
	post: FeedPost;
}

/** Open state and count of a card's comments, shared by both card layouts. */
function usePostComments({
	post,
	defaultCommentsOpen = false,
	pageComments,
}: PostCardProps) {
	const [commentsOpen, setCommentsOpen] = useState(defaultCommentsOpen);
	const [sheetOpen, setSheetOpen] = useState(false);
	const [inlineCount, setCommentCount] = useState(post.commentCount);
	const [sentCount, setSentCount] = useState(post.commentCount);
	// Read again with another count (a comment made on the post's own page).
	if (sentCount !== post.commentCount) {
		setSentCount(post.commentCount);
		setCommentCount(post.commentCount);
	}
	const commentButton = useRef<HTMLButtonElement>(null);
	const toggleComments = () => {
		if (pageComments) {
			goToPageComments();
		} else if (onPhone() && !commentsOpen) {
			setSheetOpen(true);
		} else {
			setCommentsOpen((o) => !o);
		}
	};
	return {
		commentButton,
		commentCount: pageComments?.count ?? inlineCount,
		commentsOpen,
		setCommentCount,
		setSheetOpen,
		sheetOpen,
		toggleComments,
	};
}

type PostComments = ReturnType<typeof usePostComments>;

/** The phone's comment sheet, mounted the first time it opens. */
function PostCommentsSheet({
	post,
	comments,
}: {
	post: FeedPost;
	comments: PostComments;
}) {
	const mounted = useOpenedOnce(comments.sheetOpen);
	if (!mounted) {
		return null;
	}
	return (
		<CommentsSheet
			count={comments.commentCount}
			onCountChange={(d) => comments.setCommentCount((n) => Math.max(0, n + d))}
			onOpenChange={comments.setSheetOpen}
			open={comments.sheetOpen}
			post={post}
			returnFocus={comments.commentButton}
		/>
	);
}

/**
 * A system post (safe, lottery, raid, patch...) as an announcement: its
 * themed banner, then the same likes, replies, time and menu as a post.
 */
function AnnouncementCard(props: PostCardProps & { style: AnnouncementStyle }) {
	const { post, style, onDeleted, pageComments, className } = props;
	const comments = usePostComments(props);
	const { commentCount, commentsOpen, setCommentCount, toggleComments } =
		comments;
	return (
		<article
			className={cn("px-4 py-2.5", className)}
			data-announcement={style.tier}
			id={`post-${post.id}`}
		>
			<AnnouncementBanner post={post} style={style} />
			{post.html ? (
				<PostBody
					className="mt-2 px-1"
					html={post.html}
					textClassName="text-[15px]"
				/>
			) : null}
			<div className="flex items-center justify-between gap-2">
				<PostActions
					commentButton={comments.commentButton}
					commentCount={commentCount}
					commentsOpen={commentsOpen || comments.sheetOpen}
					onToggleComments={toggleComments}
					pageComments={Boolean(pageComments)}
					post={post}
				/>
				<PostCorner onDeleted={onDeleted} post={post} />
			</div>
			{commentsOpen && !pageComments ? (
				<InlineComments onCountChange={setCommentCount} post={post} />
			) : null}
			<PostCommentsSheet comments={comments} post={post} />
		</article>
	);
}

/** One activity-feed card: user post or system event. */
export function PostCard(props: PostCardProps) {
	const { post } = props;
	const style = post.news ? null : announcementStyle(post);
	if (style && post.deleted === 0) {
		return <AnnouncementCard {...props} style={style} />;
	}
	return <PlainPostCard {...props} />;
}

/** A player's post, a news bot clipping or a deleted system post. */
function PlainPostCard(props: PostCardProps) {
	const { post, onDeleted, pageComments, className } = props;
	const comments = usePostComments(props);
	const { commentCount, commentsOpen, setCommentCount, toggleComments } =
		comments;
	const likeControl = useRef<LikeControl | null>(null);
	const { author, event, deleted } = post;
	const visible = deleted === 0;
	// A player's post on a phone: the name and its tags get the whole first
	// line, level and time go under it. Events keep their one line.
	const stacked = Boolean(author && !event);
	return (
		<article
			className={cn(
				"rounded-2xl transition-colors hover:bg-muted/50",
				className
			)}
			id={`post-${post.id}`}
		>
			<div className="flex gap-3 px-4 py-4">
				<PostAvatar post={post} />
				<div className="min-w-0 flex-1">
					<div className="flex items-start justify-between gap-2">
						<div className="min-w-0">
							<PostHeading post={post} />
							{stacked && author ? (
								<p className="flex items-center gap-1 text-muted-foreground text-xs sm:hidden">
									<CareerLevelChip
										level={author.level}
										name={author.name}
										rebirths={author.rebirths}
										steamId={author.steamId}
									/>
									<span aria-hidden>·</span>
									<PostWhen post={post} />
								</p>
							) : null}
						</div>
						<PostCorner
							onDeleted={onDeleted}
							post={post}
							timeClassName={stacked ? "max-sm:hidden" : undefined}
						/>
					</div>
					{event?.subtitle ? (
						<p className="mt-0.5 text-[15px] text-muted-foreground leading-snug">
							{event.subtitle}
						</p>
					) : null}
					{DELETED_TEXT[deleted] ? (
						<p className="mt-1 text-muted-foreground text-sm italic">
							{DELETED_TEXT[deleted]}
						</p>
					) : null}
					{visible ? (
						<DoubleTapLike onLike={() => likeControl.current?.like()}>
							<FeedPostBody photos post={post} />
						</DoubleTapLike>
					) : (
						<FeedPostBody photos={false} post={post} />
					)}
					{visible && post.linkCard ? (
						<LinkCard className="mt-2" url={post.linkCard} />
					) : null}
					{post.news && visible ? (
						<NewsClipping
							className="mt-2"
							id={`post-${post.id}`}
							item={post.news}
						/>
					) : null}
					{event?.banner ? (
						<Link
							aria-hidden="true"
							className="mt-3 block overflow-hidden rounded-2xl"
							href={event.href as Route}
							tabIndex={-1}
						>
							<div
								className="aspect-[16/7] bg-center bg-cover"
								style={{
									backgroundImage: `url(${JSON.stringify(event.banner)})`,
								}}
							/>
						</Link>
					) : null}
					{visible ? (
						<PostActions
							commentButton={comments.commentButton}
							commentCount={commentCount}
							commentsOpen={commentsOpen || comments.sheetOpen}
							likeControl={likeControl}
							onToggleComments={toggleComments}
							pageComments={Boolean(pageComments)}
							post={post}
						/>
					) : null}
					{commentsOpen && visible && !pageComments ? (
						<InlineComments onCountChange={setCommentCount} post={post} />
					) : null}
					{visible ? (
						<PostCommentsSheet comments={comments} post={post} />
					) : null}
				</div>
			</div>
		</article>
	);
}
