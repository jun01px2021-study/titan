"use client";

import { TOURNAMENT_PAGE, TOURNAMENTS_PATH } from "@hype/contracts/tournaments";
import type {
	TournamentHub as Hub,
	Tournament,
	TournamentSummary,
} from "@hype/contracts/tournaments-schemas";
import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

import { ViewerDate } from "@/components/core/viewer-date";
import { api } from "@/lib/api-client";
import { countLabel } from "@/lib/format";
import { livePoll } from "@/lib/query-policy";

import { Part, TournamentView } from "./tournament-view";

const MINUTE = 60_000;

/** A round opens or is counted by a job that runs every minute. */
const nextCheck = (hub: Hub | undefined): number | false => {
	if (hub?.current) {
		return MINUTE;
	}
	return hub?.next ? 5 * MINUTE : false;
};

const resultHref = (id: string) => ({
	pathname: TOURNAMENT_PAGE,
	query: { id },
});

const PlacesLink = ({ label, of }: { label: string; of: Tournament }) => (
	<Button
		className="pointer-coarse:h-11 max-sm:h-11"
		nativeButton={false}
		render={<Link href={resultHref(of.id)} />}
		variant="secondary"
	>
		{label}
	</Button>
);

/** Finished tournaments, newest first; each opens its results. */
function Past({ past }: { past: readonly TournamentSummary[] }) {
	return (
		<Part title="Past tournaments">
			<ul className="grid gap-2 sm:grid-cols-2">
				{past.map(({ endedAt, id, name, players, winner }) => (
					<li key={id}>
						<Link
							className="block space-y-1 rounded-xl bg-card p-4 outline-none transition-colors hover:bg-tint-strong focus-visible:ring-2 focus-visible:ring-ring"
							href={resultHref(id)}
						>
							<span className="block break-words font-medium text-sm">
								{name}
							</span>
							<span className="block text-muted-foreground text-xs">
								{winner ? `${winner.name} won. ` : "Nobody won. "}
								{countLabel(players, "player")}, ended{" "}
								<ViewerDate at={endedAt} />
							</span>
						</Link>
					</li>
				))}
			</ul>
		</Part>
	);
}

/**
 * The tournament that runs, else the next one, else the last results (#108).
 * An open page follows the rounds by itself.
 */
export function TournamentHub({ initial }: { initial: Hub }) {
	const { data } = useQuery({
		initialData: initial,
		queryFn: () => api.get<Hub>(TOURNAMENTS_PATH),
		queryKey: ["tournaments", "hub"],
		refetchInterval: livePoll<Hub>(nextCheck),
		staleTime: MINUTE,
	});
	const { current, last, next, past } = data;
	const main = current ?? next ?? last;
	// The one on top is not listed again.
	const older = past.filter(({ id }) => id !== main?.id);
	return (
		<div className="space-y-10">
			{main ? null : (
				<Empty className="bg-card py-12">
					<EmptyHeader>
						<EmptyTitle>No tournament yet</EmptyTitle>
						<EmptyDescription>
							The next one shows here as soon as it has a date. You need no
							sign-up: everyone who plays in the first round is in.
						</EmptyDescription>
					</EmptyHeader>
				</Empty>
			)}
			{main && main === last ? (
				<p className="text-muted-foreground text-sm">
					The next tournament has no date yet. These are the last results.
				</p>
			) : null}
			{main ? (
				<TournamentView tournament={main}>
					{main === last ? (
						<PlacesLink label="See every place" of={main} />
					) : null}
					{main === current && main.rounds[0]?.state === "done" ? (
						<PlacesLink label="See who is out" of={main} />
					) : null}
				</TournamentView>
			) : null}
			{current && next ? (
				<p className="text-muted-foreground text-sm">
					Next: {next.name}, starts{" "}
					<ViewerDate at={next.startsAt} format="time" />
				</p>
			) : null}
			{older.length > 0 ? <Past past={older} /> : null}
		</div>
	);
}
