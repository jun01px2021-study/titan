"use client";

import type { OwnPet } from "@hype/contracts/pets/api";
import type { PetBreedingResponse } from "@hype/contracts/pets/breeding-api";
import { Skeleton } from "@hype/ui/components/skeleton";
import { useState } from "react";

import { useIsMinor } from "@/components/age/use-minor";
import { QueryError } from "@/components/site/query-state";

import { BredEggCard } from "./bred-egg-card";
import { BredPet } from "./bred-pet";
import { useBredEgg } from "./breeding-api";
import { PairPicker } from "./pair-picker";

/**
 * Breeding (#2017), one thing at a time: the pair to pick, the egg that waits,
 * then the pet that came out.
 */
export function BreedingView({
	initial,
	petId,
}: {
	initial: PetBreedingResponse | undefined;
	/** The pet the player came from. */
	petId: string | null;
}) {
	const minor = useIsMinor();
	const breeding = useBredEgg(initial, !minor);
	const [hatched, setHatched] = useState<OwnPet | null>(null);
	if (minor) {
		return (
			<p className="text-muted-foreground text-sm">
				You must be 18 or older to breed pets.
			</p>
		);
	}
	if (hatched) {
		return <BredPet onDone={() => setHatched(null)} own={hatched} />;
	}
	if (!breeding.data) {
		return breeding.error ? (
			<QueryError
				error={breeding.error}
				onRetry={() => breeding.refetch()}
				title="Couldn't load your egg"
			/>
		) : (
			<Skeleton className="h-64 w-full" />
		);
	}
	const { egg, now } = breeding.data;
	return egg ? (
		<BredEggCard egg={egg} key={egg.id} now={now} onHatched={setHatched} />
	) : (
		<PairPicker petId={petId} />
	);
}
