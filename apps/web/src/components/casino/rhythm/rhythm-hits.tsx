"use client";

import type { RhythmDetail } from "@hype/contracts/rhythm";
import { rhythmGrade } from "@hype/contracts/rhythm-rules";
import { Skeleton } from "@hype/ui/components/skeleton";

import { QueryError } from "@/components/site/query-state";
import { countLabel } from "../format";
import { LANES } from "./rhythm-run";
import { useRoundDetail } from "./use-rhythm";
import { hitText, secondsText } from "./words";

const HIT = "rounded-md px-2 py-1 tabular-nums";
const LOOK = {
	good: "bg-tint",
	missed: "bg-destructive/10 text-destructive",
	perfect: "bg-success/10 text-success",
};

function Hits({ detail: { hits, loose, spread } }: { detail: RhythmDetail }) {
	return (
		<div className="space-y-3">
			{spread === null ? null : (
				<p>
					Most hits are within {spread} ms of the usual timing of this round.
				</p>
			)}
			<ol aria-label="Every note" className="flex flex-wrap gap-1 text-xs">
				{hits.map(({ at, lane, offset }) => (
					<li
						className={`${HIT} ${
							LOOK[offset === null ? "missed" : rhythmGrade(offset)]
						}`}
						key={`${at}-${lane}`}
					>
						{secondsText(at)} {LANES[lane]?.name}, {hitText(offset)}
					</li>
				))}
			</ol>
			{loose.length > 0 ? (
				<>
					<p>{countLabel(loose.length, "press", "presses")} without a note</p>
					<ul
						aria-label="Presses without a note"
						className="flex flex-wrap gap-1 text-xs"
					>
						{loose.map(({ at, lane }, n) => (
							<li
								className={`${HIT} bg-tint`}
								// biome-ignore lint/suspicious/noArrayIndexKey: the list never changes, and one moment can be in it twice.
								key={n}
							>
								{secondsText(at)} {LANES[lane]?.name}
							</li>
						))}
					</ul>
				</>
			) : null}
		</div>
	);
}

/** The hit list of a round; `staff` reads the round of any player. */
export function RhythmHits({ id, staff }: { id: string; staff: boolean }) {
	const query = useRoundDetail(id, staff);
	if (query.data) {
		return <Hits detail={query.data} />;
	}
	if (query.error) {
		return (
			<QueryError
				className="rounded-lg bg-tint"
				error={query.error}
				onRetry={() => query.refetch()}
				title="Couldn't load the hits"
			/>
		);
	}
	return <Skeleton className="h-40" />;
}
