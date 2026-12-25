"use client";

import type { ContestPhase, ContestType } from "@hype/contracts/art-contests";
import type {
	ContestDetail,
	ContestEntriesPage,
	ContestEntry,
	ContestVoteResult,
} from "@hype/contracts/art-contests-schemas";
import { Badge } from "@hype/ui/components/badge";
import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { Skeleton } from "@hype/ui/components/skeleton";
import { cn } from "@hype/ui/lib/utils";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { CheckIcon } from "lucide-react";
import { useState } from "react";

import {
	MediaViewer,
	VIEWER_THUMB,
	ViewerTrigger,
} from "@/components/media-viewer/media-viewer";
import { InfiniteEnd, uniqueItems } from "@/components/site/infinite-list";
import { QueryState } from "@/components/site/query-state";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { api } from "@/lib/api-client";
import { countLabel } from "@/lib/format";
import { instantView, useInstantSave } from "@/lib/instant-save";

import { contestEntriesKey, contestKey, contestPath } from "./contest-queries";
import { EntryAuthor } from "./entry-author";

const GRID: Record<ContestType, string> = {
	avatarFrame: "grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4",
	banner: "grid gap-3 sm:grid-cols-2 xl:grid-cols-3",
};
const SHAPE: Record<ContestType, string> = {
	avatarFrame: "aspect-square object-contain",
	banner: "aspect-[16/7] object-cover",
};

const EMPTY: Record<ContestPhase, string> = {
	finished: "Nobody sent in a picture for this contest.",
	submissions: "Be the first to send in a picture.",
	upcoming: "The pictures show here once players can send them in.",
	voting: "There is nothing to vote on in this contest.",
};

interface Vote {
	contestId: string;
	/** Null takes the vote back. */
	entryId: string | null;
}

/** The viewer's vote: give it, move it, or take it back. */
function useVote(contest: ContestDetail) {
	const { id, myVote } = contest;
	const queryClient = useQueryClient();
	const key = contestKey(id);
	const vote = useInstantSave<Vote, ContestVoteResult>({
		failed: () => "Your vote was not changed",
		refresh: () => {
			// After a refusal voting may be over, or staff removed the entry.
			queryClient.invalidateQueries({ queryKey: key });
		},
		save: ({ contestId, entryId }) =>
			entryId
				? api.put<ContestVoteResult>(`${contestPath(contestId)}/vote`, {
						entryId,
					})
				: api.delete<ContestVoteResult>(`${contestPath(contestId)}/vote`),
		scope: ["contest-vote", id],
		views: [
			instantView<ContestDetail, Vote, ContestVoteResult>({
				queryKey: key,
				saved: (old, _vote, { entryId }) => ({ ...old, myVote: entryId }),
				show: (old, { entryId }) => ({ ...old, myVote: entryId }),
			}),
		],
	});
	return (entryId: string) =>
		vote.mutate({
			contestId: id,
			entryId: entryId === myVote ? null : entryId,
		});
}

function VoteButton({
	entry,
	onPress,
	voted,
}: {
	entry: ContestEntry;
	onPress: () => void;
	voted: boolean;
}) {
	return (
		<Button
			aria-label={
				voted
					? `You voted for ${entry.title}. Press to take your vote back.`
					: `Vote for ${entry.title}`
			}
			aria-pressed={voted}
			className="h-10 pointer-coarse:h-11 w-full max-sm:h-11"
			onClick={onPress}
			variant={voted ? "default" : "secondary"}
		>
			{voted ? <CheckIcon aria-hidden /> : null}
			{voted ? "Your vote" : "Vote"}
		</Button>
	);
}

/** One entry: the picture, its title and maker, and the vote. */
function EntryCard({
	canVote,
	entry,
	onVote,
	type,
	voted,
}: {
	canVote: boolean;
	entry: ContestEntry;
	onVote: () => void;
	type: ContestType;
	voted: boolean;
}) {
	const { author, id, mine, picture, title, votes } = entry;
	return (
		<li className="flex min-w-0 flex-col gap-3 rounded-2xl bg-card p-3">
			<ViewerTrigger
				aria-label={`Open ${title}`}
				className="block w-full overflow-hidden rounded-xl bg-tint outline-none focus-visible:ring-2 focus-visible:ring-ring"
				itemId={id}
			>
				{(imageRef) => (
					// biome-ignore lint/performance/noImgElement: a player's upload, served from the media storage
					<img
						alt={title}
						className={cn("w-full", SHAPE[type], VIEWER_THUMB)}
						height={picture.height}
						loading="lazy"
						ref={imageRef}
						src={picture.url}
						width={picture.width}
					/>
				)}
			</ViewerTrigger>
			<div className="min-w-0 flex-1 space-y-2">
				<h3 className="break-words font-medium text-sm leading-tight">
					{title}
				</h3>
				<EntryAuthor author={author} />
			</div>
			{votes === null ? null : (
				<p className="font-medium text-sm tabular-nums">
					{countLabel(votes, "vote")}
				</p>
			)}
			{mine ? (
				<Badge className="self-start" variant="secondary">
					Your entry
				</Badge>
			) : null}
			{canVote && !mine ? (
				<VoteButton entry={entry} onPress={onVote} voted={voted} />
			) : null}
		</li>
	);
}

function GallerySkeleton({ type }: { type: ContestType }) {
	return (
		<div aria-hidden className={GRID[type]}>
			{["a", "b", "c", "d"].map((key) => (
				<Skeleton className={cn("w-full rounded-2xl", SHAPE[type])} key={key} />
			))}
		</div>
	);
}

/** What to do while voting is open. */
function VotingNote({
	contestId,
	signedIn,
}: {
	contestId: string;
	signedIn: boolean;
}) {
	return (
		<div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-tint p-4">
			<p className="text-sm">
				Vote for the picture you like most. You have one vote and can move it
				until voting ends. The counts show after that.
			</p>
			{signedIn ? null : (
				<SteamSignInButton
					callbackURL={`/contests/${contestId}`}
					label="Sign in to vote"
				/>
			)}
		</div>
	);
}

/**
 * The entries of a contest: oldest first, most votes first once voting is
 * over. `initial` is the first page the server read for this phase.
 */
export function EntryGallery({
	contest,
	initial,
	signedIn,
}: {
	contest: ContestDetail;
	initial?: ContestEntriesPage;
	signedIn: boolean;
}) {
	const { entries: count, id, myVote, phase, type } = contest;
	const [firstPhase] = useState(phase);
	const vote = useVote(contest);
	const query = useInfiniteQuery({
		getNextPageParam: (last: ContestEntriesPage) =>
			last.page < last.pages ? last.page + 1 : undefined,
		initialData:
			initial && phase === firstPhase
				? { pageParams: [1], pages: [initial] }
				: undefined,
		initialPageParam: 1,
		queryFn: ({ pageParam }) =>
			api.get<ContestEntriesPage>(`${contestPath(id)}/entries`, {
				page: pageParam,
			}),
		queryKey: contestEntriesKey(id, phase),
		staleTime: 60_000,
	});
	const entries = uniqueItems(query.data?.pages, (entry) => entry.id);
	const voting = phase === "voting" && count > 0;
	return (
		<section className="space-y-3">
			<h2 className="font-semibold text-lg">
				Entries{" "}
				<span className="text-muted-foreground tabular-nums">({count})</span>
			</h2>
			{voting ? <VotingNote contestId={id} signedIn={signedIn} /> : null}
			<QueryState
				empty={
					<Empty className="bg-card py-12">
						<EmptyHeader>
							<EmptyTitle>No entries</EmptyTitle>
							<EmptyDescription>{EMPTY[phase]}</EmptyDescription>
						</EmptyHeader>
					</Empty>
				}
				error={query.data ? null : query.error}
				errorTitle="Couldn't load the entries"
				isEmpty={entries.length === 0}
				loading={query.isPending}
				onRetry={query.refetch}
				skeleton={<GallerySkeleton type={type} />}
			>
				<MediaViewer
					items={entries.map(({ author, id: entryId, picture, title }) => ({
						alt: title,
						caption: title,
						height: picture.height,
						id: entryId,
						meta: author.name,
						src: picture.url,
						width: picture.width,
					}))}
				>
					<ul className={GRID[type]}>
						{entries.map((entry) => (
							<EntryCard
								canVote={voting && signedIn}
								entry={entry}
								key={entry.id}
								onVote={() => vote(entry.id)}
								type={type}
								voted={entry.id === myVote}
							/>
						))}
					</ul>
				</MediaViewer>
				<InfiniteEnd
					count={entries.length}
					noun="entries"
					query={query}
					skeletonClassName="h-40"
				/>
			</QueryState>
		</section>
	);
}
