"use client";

// The page of Black vs White (#380): the event on now and the earlier ones.
import type { TugEventView, TugState } from "@hype/contracts/tug-of-war";
import { Empty, EmptyHeader, EmptyTitle } from "@hype/ui/components/empty";

import { QueryState, SkeletonList } from "@/components/site/query-state";
import { formatDayUtc, formatNumberFull } from "@/lib/format";

import { TugEvent } from "./tug-event";
import { standing } from "./tug-text";
import { useTug } from "./use-tug";

function PastEvents({ events }: { events: TugEventView[] }) {
	if (events.length === 0) {
		return null;
	}
	return (
		<section className="space-y-3">
			<h2 className="font-semibold text-lg">Earlier events</h2>
			<ul className="space-y-2">
				{events.map((event) => (
					<li
						className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-card p-4"
						key={event.id}
					>
						<div className="min-w-0">
							<p className="text-pretty font-semibold">{event.name}</p>
							<p className="text-muted-foreground text-sm">
								{formatDayUtc(event.endedAt)}
							</p>
						</div>
						<div className="text-sm sm:text-right">
							<p className="font-semibold">{standing(event)}</p>
							<p className="text-muted-foreground tabular-nums">
								Black {formatNumberFull(event.teams.black.score)}, White{" "}
								{formatNumberFull(event.teams.white.score)} XP a player
							</p>
						</div>
					</li>
				))}
			</ul>
		</section>
	);
}

export function TugView({ initial }: { initial: TugState | null }) {
	const query = useTug(initial);
	const state = query.data;
	return (
		<div className="space-y-8">
			<QueryState
				empty={
					<Empty className="rounded-3xl bg-card">
						<EmptyHeader>
							<EmptyTitle>No Black vs White event is on right now.</EmptyTitle>
						</EmptyHeader>
					</Empty>
				}
				error={state ? null : query.error}
				errorTitle="Couldn't load the event"
				isEmpty={!state?.event}
				loading={query.isPending}
				onRetry={() => query.refetch()}
				skeleton={<SkeletonList className="h-28" count={3} />}
			>
				{state?.event ? (
					<TugEvent
						event={state.event}
						onTimeUp={() => query.refetch()}
						viewer={state.viewer}
					/>
				) : null}
			</QueryState>
			<PastEvents events={state?.past ?? []} />
		</div>
	);
}
