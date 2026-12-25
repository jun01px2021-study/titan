"use client";

import { Skeleton } from "@hype/ui/components/skeleton";

/** The title and the line below it. */
function HeadSkeleton() {
	return (
		<div className="mb-5 space-y-2">
			<Skeleton className="h-8 w-56 max-w-full" />
			<Skeleton className="h-4 w-72 max-w-full" />
		</div>
	);
}

/** A weapon: its picture, its stats and the open votes. */
export function WeaponSkeleton() {
	return (
		<>
			<HeadSkeleton />
			<div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
				<Skeleton className="h-52 rounded-xl md:h-80" />
				<div className="space-y-2">
					<Skeleton className="h-5 w-40" />
					<Skeleton className="h-24 rounded-lg" />
					<Skeleton className="h-16 rounded-lg" />
				</div>
			</div>
			<Skeleton className="mt-10 h-6 w-32" />
			<Skeleton className="mt-4 h-40 rounded-xl" />
		</>
	);
}

/** A suggested change: old and new, and the vote beside it. */
export function VoteSkeleton() {
	return (
		<>
			<HeadSkeleton />
			<div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
				<Skeleton className="h-96 rounded-xl" />
				<Skeleton className="h-56 rounded-xl" />
			</div>
		</>
	);
}

/** The form for a change: the weapon beside its boxes. */
export function SuggestSkeleton() {
	return (
		<>
			<HeadSkeleton />
			<div className="grid items-start gap-4 lg:grid-cols-[21rem_minmax(0,1fr)]">
				<Skeleton className="h-24 rounded-xl lg:h-80" />
				<Skeleton className="h-80 rounded-xl" />
			</div>
		</>
	);
}
