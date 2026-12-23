"use client";

import type { PostDraft, PostDraftList } from "@hype/contracts/post-drafts";
import { POST_DRAFTS_PATH } from "@hype/contracts/social-limits";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2Icon } from "lucide-react";

import { ConfirmButton } from "@/components/core/confirm-button";
import { QueryState, SkeletonList } from "@/components/site/query-state";
import { RelativeTime } from "@/components/site/relative-time";
import { errorToast } from "@/components/social/feedback";
import { api } from "@/lib/api-client";
import { type DraftSession, draftLine } from "@/lib/post-draft-session";
import { deleteDraft, isTaken } from "./live-drafts";

const DRAFTS_KEY = ["social", "drafts"];

const pictureCount = (count: number) =>
	count === 1 ? "1 picture" : `${count} pictures`;

/** Where the post will go, when it is not simply everyone's feed. */
function placeOf({ audience, guestbook }: PostDraft): string | null {
	if (guestbook) {
		return `${guestbook.name}'s guestbook`;
	}
	return audience === "public" ? null : "For your guild";
}

function DraftRow({
	draft,
	onDelete,
	onOpen,
}: {
	draft: PostDraft;
	onDelete: () => void;
	onOpen: () => void;
}) {
	const [picture] = draft.pictures;
	const place = placeOf(draft);
	return (
		<li className="flex items-center gap-1 rounded-xl pr-2 transition-colors hover:bg-muted">
			<button
				className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
				onClick={onOpen}
				type="button"
			>
				<span className="min-w-0 flex-1">
					<span className="line-clamp-2 break-words text-[15px] leading-5">
						{draftLine(draft.text) || pictureCount(draft.pictures.length)}
					</span>
					<span className="mt-0.5 flex min-w-0 gap-1.5 text-muted-foreground text-xs">
						<RelativeTime className="shrink-0" date={draft.updatedAt} />
						{place ? <span className="truncate">{place}</span> : null}
					</span>
				</span>
				{picture ? (
					// biome-ignore lint/performance/noImgElement: the player's own upload, shown small
					<img
						alt=""
						className="size-11 shrink-0 rounded-lg bg-muted object-cover"
						decoding="async"
						height={44}
						src={picture}
						width={44}
					/>
				) : null}
			</button>
			<ConfirmButton
				className="text-muted-foreground"
				confirmLabel="Delete"
				description="It is gone on all your devices."
				destructive
				label="Delete draft"
				onConfirm={onDelete}
				size="icon-sm"
				title="Delete this draft?"
				variant="ghost"
			>
				<Trash2Icon />
			</ConfirmButton>
		</li>
	);
}

/**
 * The writer's drafts (#240), last saved first, in the post window. What was
 * being written (`session`) is saved before the list loads, so it is in it.
 */
export function PostDraftsList({
	onDeleted,
	onOpen,
	session,
}: {
	onDeleted: (id: string) => void;
	onOpen: (draft: PostDraft) => void;
	session: DraftSession;
}) {
	const queryClient = useQueryClient();
	const drafts = useQuery({
		// Never an old copy: a draft goes on from what the account has now.
		gcTime: 0,
		queryFn: async () => {
			await session.save();
			return api.get<PostDraftList>(POST_DRAFTS_PATH);
		},
		queryKey: DRAFTS_KEY,
	});
	const remove = useMutation({
		mutationFn: deleteDraft,
		onError: (error) => {
			errorToast(error, "Couldn't delete the draft.");
			drafts.refetch();
		},
		onMutate: (id) => {
			queryClient.setQueryData<PostDraftList>(
				DRAFTS_KEY,
				(list) =>
					list && { items: list.items.filter((draft) => draft.id !== id) }
			);
		},
		onSettled: (_done, _error, id) => onDeleted(id),
	});
	const items = drafts.data?.items.filter(({ id }) => !isTaken(id)) ?? [];
	return (
		<div className="px-2 pt-1 pb-3 max-sm:shrink-0 sm:min-h-64 sm:overflow-y-auto">
			<QueryState
				empty={
					<Empty>
						<EmptyHeader>
							<EmptyTitle>No drafts yet</EmptyTitle>
							<EmptyDescription>
								Close the window while you write and your post is kept here.
								Only you can see it.
							</EmptyDescription>
						</EmptyHeader>
					</Empty>
				}
				error={drafts.error}
				errorTitle="Couldn't load your drafts"
				isEmpty={items.length === 0}
				loading={drafts.isPending}
				onRetry={drafts.refetch}
				skeleton={
					<div className="flex flex-col gap-1.5 px-1">
						<SkeletonList className="h-15 rounded-xl" count={3} />
					</div>
				}
			>
				<ul className="flex flex-col gap-0.5">
					{items.map((draft) => (
						<DraftRow
							draft={draft}
							key={draft.id}
							onDelete={() => remove.mutate(draft.id)}
							onOpen={() => onOpen(draft)}
						/>
					))}
				</ul>
			</QueryState>
		</div>
	);
}
