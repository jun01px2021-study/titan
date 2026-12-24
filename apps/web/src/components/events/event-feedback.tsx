"use client";

import type { EventFeedbackView } from "@hype/contracts/event-feedback";
import { Button } from "@hype/ui/components/button";
import { Skeleton } from "@hype/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { Stars } from "@/components/map-db/shared/stars";
import { QueryError } from "@/components/site/query-state";
import { SIDE_TITLE } from "@/components/site/section-title";
import { api } from "@/lib/api-client";
import { countLabel } from "@/lib/format";

import { EventFeedbackForm } from "./event-feedback-form";
import { feedbackKey } from "./event-feedback-key";
import { EventFeedbackSummaryCard } from "./event-feedback-summary";

function Part({ children, title }: { children: ReactNode; title: string }) {
	return (
		<section className="space-y-3">
			<h2 className={SIDE_TITLE}>{title}</h2>
			{children}
		</section>
	);
}

/** The viewer's part: the form, their closed rating, or the way to sign in. */
function OwnRating({
	eventId,
	signedIn,
	view: { canRate, mine, until },
}: {
	eventId: string;
	signedIn: boolean;
	view: EventFeedbackView;
}) {
	if (canRate) {
		return (
			<Part title="Rate this event">
				<EventFeedbackForm eventId={eventId} mine={mine} until={until} />
			</Part>
		);
	}
	if (mine) {
		return (
			<Part title="Your rating">
				<div className="space-y-2 rounded-2xl bg-card p-4">
					<Stars label={countLabel(mine.rating, "star")} value={mine.rating} />
					{mine.comment ? (
						<p className="whitespace-pre-wrap break-words text-sm">
							{mine.comment}
						</p>
					) : null}
				</div>
			</Part>
		);
	}
	if (signedIn || !until) {
		return null;
	}
	return (
		<Part title="Rate this event">
			<div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-4">
				<p className="text-sm">Were you there? Sign in to rate it.</p>
				<Button
					className="h-11 px-5"
					nativeButton={false}
					render={
						<Link
							href={
								`/login?callbackURL=${encodeURIComponent(`/events/${eventId}`)}` as Route
							}
						/>
					}
				>
					Sign in
				</Button>
			</div>
		</Part>
	);
}

/**
 * Feedback on an event that has ended (#389): players who took part rate it,
 * the hosts and staff read the summary. Nothing for everyone else.
 */
export function EventFeedback({
	eventId,
	expected,
	signedIn,
}: {
	eventId: string;
	/** The viewer surely gets something here: hold its place while it loads. */
	expected: boolean;
	signedIn: boolean;
}) {
	const query = useQuery({
		queryFn: () =>
			api.get<EventFeedbackView>(`/api/events/${eventId}/feedback`),
		queryKey: feedbackKey(eventId),
	});
	const view = query.data;
	if (!view) {
		if (!expected) {
			return null;
		}
		return (
			<Part title="Feedback">
				{query.isError ? (
					<QueryError
						className="bg-card"
						error={query.error}
						onRetry={query.refetch}
						title="Couldn't load the feedback"
					/>
				) : (
					<Skeleton className="h-40 rounded-2xl" />
				)}
			</Part>
		);
	}
	return (
		<>
			<OwnRating eventId={eventId} signedIn={signedIn} view={view} />
			{view.summary ? (
				<Part title="Feedback">
					<EventFeedbackSummaryCard
						eventId={eventId}
						open={view.until !== null}
						summary={view.summary}
					/>
				</Part>
			) : null}
		</>
	);
}
