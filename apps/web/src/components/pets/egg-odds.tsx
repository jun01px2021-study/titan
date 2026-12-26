"use client";

import { Skeleton } from "@hype/ui/components/skeleton";

import { QueryError } from "@/components/site/query-state";

import { usePetOdds } from "./pet-api";
import { PetOdds } from "./pet-odds";

/**
 * What an egg can give, read from the API: before it is bought or hatched.
 * `fn` is the function of its item, which says what kind of egg it is.
 */
export function EggOdds({
	enabled = true,
	fn,
}: {
	enabled?: boolean;
	fn: string | null | undefined;
}) {
	const odds = usePetOdds(enabled, fn);
	if (odds.data) {
		return <PetOdds odds={odds.data} />;
	}
	return odds.error ? (
		<QueryError
			error={odds.error}
			onRetry={() => odds.refetch()}
			title="Couldn't load the odds"
		/>
	) : (
		<Skeleton className="h-72 w-full" />
	);
}
