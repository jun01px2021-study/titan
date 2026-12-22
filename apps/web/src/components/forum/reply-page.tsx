"use client";

import { plainPlayerName } from "@hype/contracts/colour-codes";
import { cn } from "@hype/ui/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthorAvatar, AuthorLine } from "@/components/social/author";
import { CommentItem } from "@/components/social/comment-item";
import { ROW_LOOK } from "@/components/social/comment-layout";
import { RemovedRow } from "@/components/social/comment-rows";
import { countReplies } from "@/components/social/comment-threads";
import { POST_BLEED } from "@/components/social/post-inset";
import { PostRow } from "@/components/social/post-row";
import { PlayerLink } from "@/components/social/profile-hover";
import { TimeAgo } from "@/components/social/time-ago";
import type { FeedComment } from "@/components/social/types";
import { useStartAt } from "@/components/social/use-start-at";
import { api } from "@/lib/api-client";
import { type CommentsData, commentsKey, commentsUrl } from "./comments-query";
import { ReplyComposer } from "./reply-composer";
import { replyHref, threadPath } from "./reply-href";
import { ReplyList, replyRow } from "./reply-list";
import { replyAuthor, replyComment } from "./reply-source";
import { flatReplies, replyView } from "./reply-view";
import type { CommentItem as ForumReply, ThreadDetail } from "./types";
import { threadKey } from "./use-thread-actions";
import { useThreadReplies } from "./use-thread-replies";

const LOOK = ROW_LOOK.page;

/** The thread itself, above the replies it got: its title and first words. */
function ThreadRow({ thread }: { thread: ThreadDetail["thread"] }) {
	const author = replyAuthor(thread.author);
	const href = threadPath(thread.id);
	const picture = <AuthorAvatar author={author} {...LOOK.avatar} />;
	return (
		<PostRow
			avatar={
				author.steamId ? (
					<PlayerLink
						aria-label={plainPlayerName(author.name)}
						steamId={author.steamId}
					>
						{picture}
					</PlayerLink>
				) : (
					picture
				)
			}
			className={LOOK.padding}
			heading={<AuthorLine author={author} showLevel="read" stacked />}
			lineClassName={LOOK.line}
			showLevel="read"
			stacked={author}
			when={
				<Link className="hover:underline" href={href}>
					<TimeAgo date={thread.createdAt} />
				</Link>
			}
		>
			<Link
				className="mt-0.5 block font-bold text-[15px] leading-5 [overflow-wrap:anywhere] hover:underline"
				href={href}
			>
				{thread.title}
			</Link>
			{thread.excerpt ? (
				<p className="mt-1 line-clamp-3 text-[15px] text-muted-foreground [overflow-wrap:anywhere]">
					{thread.excerpt}
				</p>
			) : null}
		</PostRow>
	);
}

/**
 * One reply of a thread on its own page (#224), as a comment of a post: what
 * it answers is above it and its replies are below.
 */
export function ForumReplyPage({
	detail,
	id,
	initial,
}: {
	detail: ThreadDetail;
	id: string;
	/** The top-level comment it is under, with all its replies. */
	initial: CommentsData;
}) {
	const { thread, viewer } = detail;
	const threadId = thread.id;
	const router = useRouter();
	const queryClient = useQueryClient();
	const { data } = useQuery({
		initialData: initial,
		queryFn: () => api.get<CommentsData>(commentsUrl(threadId), { focus: id }),
		queryKey: [...commentsKey(threadId), id],
		staleTime: 15_000,
	});
	const replies = useThreadReplies(threadId, () =>
		queryClient.invalidateQueries({ queryKey: threadKey(threadId) })
	);
	useStartAt(id);

	const view = replyView(data.items, id);
	if (!view) {
		return (
			<ul>
				<RemovedRow />
			</ul>
		);
	}
	const marks = { author: thread.author, viewerIsAuthor: viewer.isAuthor };
	const row = replyRow(threadId, marks, viewer.canComment);
	const toRow = (reply: ForumReply) =>
		replyComment(reply, threadId, viewer.signedIn);
	const below = replies.withPosted(view.below.map(toRow));
	const counts = countReplies(
		replies.withPosted(flatReplies(data.items).map(toRow))
	);
	const counted = (reply: ForumReply) => ({
		...toRow(reply),
		commentCount: counts.get(reply.id) ?? 0,
	});
	const openPage = (c: FeedComment) => router.push(replyHref(threadId, c.id));
	const toThread = () => {
		queryClient.invalidateQueries({ queryKey: threadKey(threadId) });
		router.replace(threadPath(threadId));
	};
	return (
		<div className={cn(POST_BLEED, "space-y-4")}>
			<div>
				<ThreadRow thread={thread} />
				<ul>
					{view.ancestors.map(({ comment, id: above }) =>
						comment ? (
							<CommentItem
								{...row}
								comment={counted(comment)}
								key={above}
								onDeleted={() => {
									// A thread's own reply takes the ones under it along.
									if (comment.parentId) {
										replies.onDeleted(above);
									} else {
										toThread();
									}
								}}
								onEdited={replies.onEdited}
								onReply={openPage}
								threaded
							/>
						) : (
							<RemovedRow key={above} />
						)
					)}
					<CommentItem
						{...row}
						comment={counted(view.main)}
						main
						onDeleted={toThread}
						onEdited={replies.onEdited}
						onReply={() => replies.startReply(null)}
					/>
				</ul>
			</div>
			<section aria-labelledby="replies-title">
				<h2
					className="flex items-baseline gap-2 px-4 pb-1 font-bold text-lg"
					id="replies-title"
				>
					Replies
					{below.length > 0 ? (
						<span className="font-semibold text-muted-foreground text-sm tabular-nums">
							{below.length}
						</span>
					) : null}
				</h2>
				<ReplyList
					canReply={viewer.canComment}
					items={below}
					listId={id}
					marks={marks}
					replies={replies}
					threadId={threadId}
				/>
			</section>
			{/* Only why it takes no replies shows here: the box is in the bar. */}
			<div className="px-4 empty:hidden">
				<ReplyComposer
					archived={thread.archived}
					canComment={viewer.canComment}
					focusId={id}
					locked={thread.locked}
					onCancelReply={replies.cancelReply}
					onPosted={replies.onPosted}
					replyTo={replies.replyTo}
					signedIn={viewer.signedIn}
					threadId={threadId}
				/>
			</div>
		</div>
	);
}
