"use client";

import { plainPlayerName } from "@hype/contracts/colour-codes";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { EllipsisIcon, MessageCircleIcon, ReplyIcon } from "lucide-react";
import {
	type ComponentProps,
	lazy,
	Suspense,
	useState,
	useTransition,
} from "react";
import { preloadChunk, useOpenedOnce } from "@/components/core/lazy-dialog";
import { Prose } from "@/components/site/prose";
import { useReportedFold } from "@/components/support/reported-fold";
import { splitPictures } from "@/lib/picture-attachments";
import { ROW_BUTTON, ROW_ICON } from "./action-row";
import { AuthorAvatar, AuthorLine } from "./author";
import { AuthorLiked, PostAuthorBadge } from "./author-marks";
import { useCommentGestures } from "./comment-gestures";
import { FoldedRow, PendingRow } from "./comment-rows";
import { isPendingComment } from "./comment-threads";
import { EditedLabel } from "./edit-history";
import { HeldComment } from "./held-comment";
import { LikeButton } from "./like-button";
import { TimeAgo } from "./time-ago";
import type { AuthorSummary, FeedComment } from "./types";

const loadMenu = () => import("./comment-menu");
const CommentMenu = lazy(() =>
	loadMenu().then((m) => ({ default: m.CommentMenu }))
);
const preloadMenu = preloadChunk(loadMenu);

/**
 * `page`: the post's own page. `inline`: under a post in the feed. `sheet`:
 * the phone's comments sheet.
 */
export type CommentsLayout = "page" | "inline" | "sheet";

/** Left edge of a thread's replies: under the text of its comment. */
export const REPLY_INDENT: Record<CommentsLayout, string> = {
	inline: "pl-9",
	page: "pl-15",
	sheet: "pl-14",
};

/**
 * The thread line beside a group's replies: under the comment's picture
 * (centre 32px in, 12px inline, 30px in the sheet), from the comment's own
 * line across the gap down to the last reply or the fold row.
 */
export const REPLY_LINE: Record<CommentsLayout, string> = {
	inline: "before:left-[11px] before:-top-2.5",
	page: "before:left-[31px] before:-top-4",
	sheet: "before:left-[29px] before:-top-2.5",
};

/**
 * The round reply mark that shows behind a comment as it slides right; it
 * fills in once letting go would answer.
 */
function SwipeHint({ offset, armed }: { offset: number; armed: boolean }) {
	if (offset <= 0) {
		return null;
	}
	return (
		<span
			aria-hidden="true"
			className={cn(
				"absolute top-1/2 left-1 flex size-8 -translate-y-1/2 items-center justify-center rounded-full transition-colors duration-150",
				armed ? "bg-foreground text-background" : "bg-muted text-foreground/60"
			)}
			style={{ opacity: Math.min(1, offset / 40) }}
		>
			<ReplyIcon className="size-4" />
		</span>
	);
}

/** The button drawn until the menu's code is in; the menu draws the same one. */
function MenuButton(props: { "aria-expanded": boolean; onClick?: () => void }) {
	return (
		<Button
			{...props}
			aria-haspopup="menu"
			aria-label="Comment actions"
			className="shrink-0 text-muted-foreground"
			data-tap=""
			onFocus={preloadMenu}
			onPointerEnter={preloadMenu}
			size="icon-xs"
			variant="ghost"
		>
			<EllipsisIcon />
		</Button>
	);
}

/**
 * The comment's menu (comment-menu.tsx), loaded the first time it opens: by a
 * press on its button or a long-press on the comment. The press is a
 * transition, so the button stays put (and focused) while the chunk arrives.
 */
function CommentMenuSlot(props: ComponentProps<typeof CommentMenu>) {
	const { open, onOpenChange } = props;
	const mounted = useOpenedOnce(open);
	const [loading, startLoading] = useTransition();
	return (
		<Suspense fallback={<MenuButton aria-expanded />}>
			{mounted ? (
				<CommentMenu {...props} />
			) : (
				<MenuButton
					aria-expanded={loading}
					onClick={() => startLoading(() => onOpenChange(true))}
				/>
			)}
		</Suspense>
	);
}

/** Like and Reply as the post's own row draws them, and the author's like. */
function CommentActions({
	comment,
	postAuthor,
	viewerIsPostAuthor,
	canReply,
	onReply,
}: {
	comment: FeedComment;
	postAuthor: AuthorSummary | null;
	viewerIsPostAuthor: boolean;
	canReply: boolean;
	onReply: (comment: FeedComment) => void;
}) {
	// The author's own like shows on their photo at once, not after a reload.
	const [authorLiked, setAuthorLiked] = useState(comment.likedByPostAuthor);
	return (
		<div
			className="-ml-2 flex items-center gap-1 text-foreground"
			data-comment-actions=""
			data-post-actions=""
		>
			<LikeButton
				endpoint={`/api/social/comments/${comment.id}/like`}
				initialCount={comment.likeCount}
				initialLiked={comment.liked}
				onLikedChange={
					viewerIsPostAuthor && !comment.byPostAuthor
						? setAuthorLiked
						: undefined
				}
				size="row"
			/>
			{canReply ? (
				<Button
					aria-label={`Reply to ${plainPlayerName(comment.author.name)}`}
					className={ROW_BUTTON}
					data-tap=""
					onClick={() => onReply(comment)}
					size="icon-lg"
					title="Reply"
					variant="ghost"
				>
					<MessageCircleIcon className={ROW_ICON} strokeWidth={2} />
					<span data-quiet-word="">reply</span>
				</Button>
			) : null}
			{postAuthor && authorLiked ? (
				<AuthorLiked
					author={postAuthor}
					className="ml-1"
					fresh={!comment.likedByPostAuthor}
				/>
			) : null}
		</div>
	);
}

/** A comment on its way: its words as they were typed, its pictures below. */
export function PendingMessage({ message }: { message: string }) {
	const { text, urls } = splitPictures(message);
	return (
		<>
			{text ? (
				<p className="mt-0.5 whitespace-pre-wrap break-words text-sm">{text}</p>
			) : null}
			{urls.length > 0 ? (
				<div className="mt-1.5 flex flex-wrap gap-2">
					{urls.map((url) => (
						// biome-ignore lint/performance/noImgElement: the player's own upload, shown for a moment
						<img
							alt=""
							className="size-24 rounded-xl bg-muted object-cover"
							height={96}
							key={url}
							src={url}
							width={96}
						/>
					))}
				</div>
			) : null}
		</>
	);
}

export interface CommentItemProps {
	canReply: boolean;
	comment: FeedComment;
	layout: CommentsLayout;
	/** A reply, drawn under its comment. */
	nested?: boolean;
	/** A held reply came in: the real comment to show in its place (#788). */
	onApproved?: (comment: FeedComment) => void;
	onDeleted: () => void;
	/** Its author changed the text (#908): the comment as it is now. */
	onEdited?: (comment: FeedComment) => void;
	onReply: (comment: FeedComment) => void;
	/** Who wrote the post (null: a news or system post). */
	postAuthor: AuthorSummary | null;
	/** The viewer wrote the post and approves its held replies (#788). */
	reviewsReplies?: boolean;
	/** Has replies under it: a thread line runs down from the picture. */
	threaded?: boolean;
	viewerIsPostAuthor: boolean;
}

/** A comment, or a reply held for the author's approval (#788). */
export function CommentItem(props: CommentItemProps) {
	return props.comment.awaitingApproval ? (
		<HeldComment {...props} />
	) : (
		<PostedComment {...props} />
	);
}

function PostedComment({
	comment,
	layout,
	nested = false,
	postAuthor,
	viewerIsPostAuthor,
	canReply,
	onReply,
	onDeleted,
	onEdited,
	threaded = false,
}: CommentItemProps) {
	const [menu, setMenu] = useState(false);
	const pending = isPendingComment(comment);
	const gestures = useCommentGestures({
		canSwipe: canReply && !pending,
		onLongPress: () => setMenu(true),
		onSwipe: () => onReply(comment),
	});
	const fold = useReportedFold(comment.fold);
	const page = layout === "page";
	const sheet = layout === "sheet";
	// The sheet follows the phone apps: 28px photos at every depth.
	const avatarSize =
		sheet || !(nested || layout === "inline") ? "default" : "sm";
	const avatarClass = sheet ? "size-7" : undefined;
	const avatar = (
		<AuthorAvatar
			author={comment.author}
			className={avatarClass}
			size={avatarSize}
		/>
	);
	const metaText = sheet ? "text-[13px]" : "text-xs";
	const row = { avatar, id: comment.id, nested, page, sheet };
	if (pending) {
		return (
			<PendingRow
				{...row}
				authorLine={<AuthorLine author={comment.author} />}
				message={<PendingMessage message={comment.message} />}
				metaText={metaText}
			/>
		);
	}
	// Reported (#201): a fold row until "Show anyway"; its replies still show.
	if (fold.folded && fold.reason) {
		return (
			<FoldedRow
				{...row}
				onShow={fold.show}
				reason={fold.reason}
				threaded={threaded}
			/>
		);
	}
	return (
		<li
			className={cn(
				"relative flex touch-pan-y scroll-mt-24 gap-3 rounded-2xl transition-colors target:bg-brand/10",
				page ? "px-4 py-3 hover:bg-muted/50" : "py-2",
				sheet && "px-4",
				nested && "pl-0"
			)}
			data-comment=""
			data-comment-id={comment.id}
			id={`comment-${comment.id}`}
			{...gestures.handlers}
		>
			<SwipeHint armed={gestures.armed} offset={gestures.offset} />
			<div
				className={cn(
					"flex min-w-0 flex-1 gap-3",
					gestures.offset === 0 &&
						"transition-transform duration-200 ease-out motion-reduce:transition-none"
				)}
				style={
					gestures.offset > 0
						? { transform: `translateX(${gestures.offset}px)` }
						: undefined
				}
			>
				{threaded ? (
					<div className="flex shrink-0 flex-col items-center">
						{avatar}
						<span
							aria-hidden="true"
							className="mt-1.5 w-0.5 flex-1 rounded-full bg-foreground/15"
						/>
					</div>
				) : (
					avatar
				)}
				<div className="min-w-0 flex-1">
					<div className="flex items-center justify-between gap-2">
						<div
							className={cn(
								"flex min-w-0 items-center gap-1.5 text-muted-foreground max-sm:flex-1 max-sm:flex-wrap max-sm:gap-y-0",
								metaText
							)}
						>
							{/* Phones: the name and time on the first line (the name cut
							    with "…" only when both do not fit), the staff badge, level
							    and Author badge on a second line. */}
							<AuthorLine
								author={comment.author}
								className="max-sm:contents max-sm:[&>:first-child]:max-w-max max-sm:[&>:first-child]:grow max-sm:[&>:first-child]:basis-0 max-sm:[&>:not(:first-child)]:order-2"
								// A reply's row is narrow on phones: the name comes first.
								levelClassName={nested ? "max-sm:hidden" : undefined}
							/>
							{comment.byPostAuthor ? (
								<span className="flex shrink-0 max-sm:order-2">
									<PostAuthorBadge />
								</span>
							) : null}
							<span className="flex shrink-0 items-center gap-1.5">
								<span aria-hidden="true">·</span>
								<TimeAgo
									className="shrink-0 whitespace-nowrap"
									date={comment.createdAt}
								/>
							</span>
							{comment.editedAt ? (
								<span className="flex shrink-0 items-center gap-1.5 max-sm:order-2">
									<span aria-hidden="true" className="max-sm:hidden">
										·
									</span>
									<EditedLabel
										date={comment.editedAt}
										id={comment.id}
										type="comment"
									/>
								</span>
							) : null}
							<span
								aria-hidden="true"
								className="hidden max-sm:order-1 max-sm:block max-sm:basis-full"
							/>
						</div>
						<CommentMenuSlot
							comment={comment}
							onDeleted={onDeleted}
							onEdited={onEdited}
							onHide={fold.canHide ? fold.hide : undefined}
							onOpenChange={setMenu}
							onReported={fold.reported}
							open={menu}
						/>
					</div>
					<Prose
						className={cn("mt-0.5", page && "text-[15px]")}
						html={comment.html}
					/>
					<CommentActions
						canReply={canReply}
						comment={comment}
						onReply={onReply}
						postAuthor={postAuthor}
						viewerIsPostAuthor={viewerIsPostAuthor}
					/>
				</div>
			</div>
		</li>
	);
}
