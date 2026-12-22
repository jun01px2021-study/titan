"use client";

import { PROFILE_COMMENT_MAX_LENGTH } from "@hype/contracts/social-limits";
import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import {
	type InfiniteData,
	useInfiniteQuery,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";
import { FlagIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/core/confirm-button";
import { InfiniteEnd, uniqueItems } from "@/components/site/infinite-list";
import { QueryView } from "@/components/site/query-state";
import { AuthorAvatar, AuthorLine } from "@/components/social/author";
import { CommentComposer } from "@/components/social/comment-composer";
import { errorToast } from "@/components/social/feedback";
import { PostBody } from "@/components/social/photo-stack/post-body";
import { SignInPrompt } from "@/components/social/sign-in-prompt";
import { SAMPLE_WALL } from "@/components/social/social-samples";
import { TimeAgo } from "@/components/social/time-ago";
import type { WallComment } from "@/components/social/types";
import { ReportContentDialog } from "@/components/support/report-content-dialog";
import {
	HideAgainButton,
	ReportedNotice,
	useReportedFold,
} from "@/components/support/reported-fold";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

interface WallPage {
	items: WallComment[];
	nextCursor: string | null;
}

const PAGE = 15;

function WallItem({
	comment,
	onDeleted,
}: {
	comment: WallComment;
	onDeleted: () => void;
}) {
	const me = useMe();
	const [confirm, setConfirm] = useState(false);
	const [reporting, setReporting] = useState(false);
	const remove = useMutation({
		mutationFn: () => api.delete(`/api/social/profiles/comments/${comment.id}`),
		onError: (error) => errorToast(error),
		onSuccess: () => {
			toast.success("Comment deleted");
			onDeleted();
		},
	});
	const canReport = Boolean(me.data) && me.data?.user.id !== comment.author.id;
	const fold = useReportedFold(comment.fold);
	// Reported (#201): folded until "Show anyway".
	if (fold.folded && fold.reason) {
		return (
			<li className="flex gap-3 py-3">
				<AuthorAvatar author={comment.author} />
				<ReportedNotice
					className="flex-1 self-start"
					onShow={fold.show}
					reason={fold.reason}
				/>
			</li>
		);
	}
	return (
		<li className="flex gap-3 py-3">
			<AuthorAvatar author={comment.author} />
			<div className="min-w-0 flex-1">
				<div className="flex items-center justify-between gap-2">
					<AuthorLine author={comment.author} />
					<div className="flex items-center gap-1 text-muted-foreground text-xs">
						<TimeAgo date={comment.createdAt} />
						{fold.canHide ? <HideAgainButton onHide={fold.hide} /> : null}
						{canReport ? (
							<Button
								aria-label="Report"
								onClick={() => setReporting(true)}
								size="icon-xs"
								variant="ghost"
							>
								<FlagIcon />
							</Button>
						) : null}
						{comment.canDelete ? (
							<Button
								aria-label="Delete"
								onClick={() => setConfirm(true)}
								size="icon-xs"
								variant="ghost"
							>
								<Trash2Icon />
							</Button>
						) : null}
					</div>
				</div>
				<PostBody className="mt-0.5" html={comment.html} />
			</div>
			<ConfirmDialog
				confirmLabel="Delete"
				description="This comment will be removed from the profile."
				destructive
				onConfirm={() => remove.mutate()}
				onOpenChange={setConfirm}
				open={confirm}
				title="Delete comment?"
			/>
			<ReportContentDialog
				onOpenChange={setReporting}
				onReported={fold.reported}
				open={reporting}
				targetId={comment.id}
				type="profile_comment"
			/>
		</li>
	);
}

/** profiles.php Comments tab (load_profile_comments + post_profile_comment). */
export function ProfileWall({ steamId }: { steamId: string }) {
	const me = useMe();
	const queryClient = useQueryClient();
	const key = ["social", "wall", steamId] as const;
	const wall = useInfiniteQuery({
		getNextPageParam: (last: WallPage) => last.nextCursor ?? undefined,
		initialPageParam: undefined as string | undefined,
		queryFn: ({ pageParam }) =>
			api.get<WallPage>(`/api/social/profiles/${steamId}/comments`, {
				cursor: pageParam,
				limit: PAGE,
			}),
		queryKey: key,
	});
	const setPages = (fn: (items: WallComment[], i: number) => WallComment[]) =>
		queryClient.setQueryData<InfiniteData<WallPage>>(key, (old) =>
			old
				? {
						...old,
						pages: old.pages.map((p, i) => ({ ...p, items: fn(p.items, i) })),
					}
				: old
		);
	const attempt = useAttemptKey();
	const post = useMutation({
		mutationFn: (content: string) =>
			api.post<{ comment: WallComment }>(
				`/api/social/profiles/${steamId}/comments`,
				{ content },
				{ idempotencyKey: attempt.keyFor({ content }) }
			),
		onError: (error) =>
			errorToast(error, "An error occurred while adding your comment."),
		onSuccess: ({ comment }) => {
			attempt.reset();
			setPages((list, i) => (i === 0 ? [comment, ...list] : list));
		},
	});
	const items = uniqueItems(wall.data?.pages, (c) => c.id);
	return (
		<div className="space-y-3">
			{me.data ? (
				// The feed's reply box, like comments everywhere else (#1365).
				<CommentComposer
					maxLength={PROFILE_COMMENT_MAX_LENGTH}
					onSend={(content) => post.mutateAsync(content)}
					placeholder="Leave a comment…"
				/>
			) : (
				<SignInPrompt action="comment" />
			)}
			<QueryView
				data={wall.data ? items : undefined}
				empty={
					<Empty className="border border-dashed">
						<EmptyHeader>
							<EmptyTitle>No comments found</EmptyTitle>
							<EmptyDescription>
								Be the first to leave a comment.
							</EmptyDescription>
						</EmptyHeader>
					</Empty>
				}
				error={wall.error}
				errorTitle="Couldn't load comments"
				isEmpty={(rows) => rows.length === 0}
				label="Loading comments"
				loading={wall.isPending}
				onRetry={() => wall.refetch()}
				sample={SAMPLE_WALL}
			>
				{(rows) => (
					<ul className="divide-y">
						{rows.map((c) => (
							<WallItem
								comment={c}
								key={c.id}
								onDeleted={() =>
									setPages((list) => list.filter((x) => x.id !== c.id))
								}
							/>
						))}
					</ul>
				)}
			</QueryView>
			{wall.data ? (
				<InfiniteEnd count={items.length} noun="comments" query={wall} />
			) : null}
		</div>
	);
}
