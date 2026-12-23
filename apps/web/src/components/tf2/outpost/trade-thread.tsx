"use client";

import { MoreSkeleton } from "@/components/site/load-more";
// The comments under a trade, as on TF2 Outpost's trade page: who said what
// and when, oldest first, with the poster's own answers marked. Signed out
// the thread is read only and ends in the sign-in button.

import type { CursorPage } from "@hype/contracts/pagination";
import {
	commentBodySchema,
	type Listing,
	MAX_COMMENT_LENGTH,
	type TradeComment,
} from "@hype/contracts/tf2-trading";
import { Button, buttonVariants } from "@hype/ui/components/button";
import {
	useInfiniteQuery,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";
import { FlagIcon, Loader2Icon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import { QueryError } from "@/components/site/query-state";
import { SkeletonOf, useIsSample } from "@/components/site/skullet";
import { CommentComposer } from "@/components/social/comment-composer";
import { ReplyRow } from "@/components/social/reply-row";
import { outpostTradeHref } from "@/config/outpost-pages";
import { steamSignInUrl } from "@/lib/steam-sign-in";
import {
	addTradeComment,
	deleteTradeComment,
	listTradeComments,
} from "@/lib/tf2/trading";
import { toast } from "@/lib/toast";
import { SAMPLE_COMMENTS } from "./outpost-sample";
import { ReportDialog } from "./report-dialog";
import { tradeError } from "./trade-errors";
import { OUTPOST_KEY, refreshTrades, rowsOf } from "./use-trades";

const commentsKey = (postId: string) =>
	[...OUTPOST_KEY, "comments", postId] as const;

function Comment({
	comment,
	deleting,
	meId,
	onDelete,
}: {
	comment: TradeComment;
	deleting: boolean;
	meId: string | null;
	onDelete: () => void;
}) {
	const [reporting, setReporting] = useState(false);
	const mine = meId !== null && comment.author.id === meId;
	const { image, name, steamId } = comment.author;
	return (
		<ReplyRow
			actions={
				<>
					{mine ? (
						<Button
							aria-label="Delete your comment"
							disabled={deleting}
							onClick={onDelete}
							size="icon-sm"
							title="Delete"
							variant="ghost"
						>
							{deleting ? (
								<Loader2Icon aria-hidden className="animate-spin" />
							) : (
								<Trash2Icon aria-hidden />
							)}
						</Button>
					) : null}
					{meId !== null && !mine ? (
						<Button
							aria-label={`Report the comment by ${comment.by}`}
							onClick={() => setReporting(true)}
							size="icon-sm"
							title="Report"
							variant="ghost"
						>
							<FlagIcon aria-hidden />
						</Button>
					) : null}
					{reporting ? (
						<ReportDialog
							onOpenChange={setReporting}
							open={reporting}
							target={{
								commentId: comment.id,
								kind: "comment",
								postId: comment.postId,
							}}
						/>
					) : null}
				</>
			}
			author={{ avatar: image, name, steamId }}
			badge={
				comment.byOwner ? (
					<span className="inline-flex h-5 shrink-0 items-center rounded-full bg-brand px-2 font-semibold text-brand-foreground text-xs">
						Poster
					</span>
				) : null
			}
			createdAt={comment.when}
			edited={comment.editedAt !== null}
			html={comment.html}
			id={comment.id}
		/>
	);
}

/** The feed's reply box; the text is held to the trade rules first. */
function Composer({ postId }: { postId: string }) {
	const client = useQueryClient();
	const post = useMutation({
		mutationFn: (text: string) => addTradeComment(postId, text),
		onError: (error) =>
			toast.error(tradeError(error, "Couldn't post the comment.")),
		onSuccess: () => {
			client.invalidateQueries({ queryKey: commentsKey(postId) });
			// The count on the trade's row follows.
			refreshTrades(client);
		},
	});
	const send = (text: string) => {
		const checked = commentBodySchema.safeParse(text);
		if (!checked.success) {
			const problem =
				checked.error.issues[0]?.message ?? "Write a comment first.";
			toast.error(problem);
			return Promise.reject(new Error(problem));
		}
		return post.mutateAsync(checked.data);
	};
	return <CommentComposer maxLength={MAX_COMMENT_LENGTH} onSend={send} />;
}

export function TradeThread({
	id,
	listing,
	meId,
}: {
	/** The id the count button points at. */
	id: string;
	listing: Listing;
	meId: string | null;
}) {
	const client = useQueryClient();
	// A trade drawn as a skeleton's sample reads no comments.
	const sample = useIsSample();
	const query = useInfiniteQuery({
		enabled: !sample,
		getNextPageParam: (last: CursorPage<TradeComment>) => last.nextCursor,
		initialPageParam: undefined as string | undefined,
		queryFn: ({ pageParam }) =>
			listTradeComments(listing.id, pageParam ?? undefined),
		queryKey: commentsKey(listing.id),
	});
	const remove = useMutation({
		mutationFn: (commentId: string) =>
			deleteTradeComment(listing.id, commentId),
		onError: (error) =>
			toast.error(tradeError(error, "Couldn't delete the comment.")),
		onSuccess: () => {
			client.invalidateQueries({ queryKey: commentsKey(listing.id) });
			refreshTrades(client);
		},
	});
	const comments = rowsOf(query.data);
	const open = listing.status !== "closed";

	return (
		<div className="space-y-4 rounded-lg bg-muted/50 p-3 sm:p-4" id={id}>
			{query.error ? (
				<QueryError
					error={query.error}
					onRetry={() => query.refetch()}
					title="Couldn't load the comments"
				/>
			) : null}
			{query.isPending || comments.length > 0 ? (
				<SkeletonOf
					data={query.isPending ? null : comments}
					label="Loading the comments"
					sample={SAMPLE_COMMENTS}
				>
					{(rows) => (
						<ol className="-mx-3 space-y-1 sm:-mx-4">
							{rows.map((comment) => (
								<Comment
									comment={comment}
									deleting={remove.isPending && remove.variables === comment.id}
									key={comment.id}
									meId={meId}
									onDelete={() => remove.mutate(comment.id)}
								/>
							))}
						</ol>
					)}
				</SkeletonOf>
			) : null}
			{query.isFetchingNextPage ? (
				<MoreSkeleton
					className="h-14 rounded-lg"
					label="Loading later comments"
				/>
			) : null}
			{query.hasNextPage && !query.isFetchingNextPage ? (
				<Button
					onClick={() => query.fetchNextPage()}
					size="sm"
					variant="secondary"
				>
					Later comments
				</Button>
			) : null}
			{open && meId !== null ? <Composer postId={listing.id} /> : null}
			{open && meId === null ? (
				<a
					className={buttonVariants({ size: "sm" })}
					href={steamSignInUrl(outpostTradeHref(listing.id))}
				>
					Sign in to comment
				</a>
			) : null}
		</div>
	);
}
