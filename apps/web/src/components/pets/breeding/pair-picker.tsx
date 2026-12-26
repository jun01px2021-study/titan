"use client";

// Two pets, what their young can be, and the price (#2017). Everything the
// player agrees to stands over the button, so it asks nothing again.
import type { OwnPet, PetsResponse } from "@hype/contracts/pets/api";
import type {
	PetBreedingOddsResponse,
	PetPartner,
} from "@hype/contracts/pets/breeding-api";
import { petGenderText } from "@hype/contracts/pets/gender";
import { Button } from "@hype/ui/components/button";
import { Skeleton } from "@hype/ui/components/skeleton";
import { HeartIcon } from "lucide-react";
import { useState } from "react";

import { useInvalidateInventory } from "@/components/inventory/hooks";
import { ItemPickerDialog } from "@/components/items/picker/item-picker";
import { QueryError } from "@/components/site/query-state";
import { formatCreditsFull } from "@/lib/format";

import { useOwnPets } from "../pet-api";
import {
	choiceOf,
	NoPetYet,
	nameOf,
	type PetChoice,
	petChoices,
} from "../pet-choice";
import { useBreedingOdds, useBreedPets, usePetPartners } from "./breeding-api";
import { BreedingOdds } from "./breeding-odds";
import { blockedBy, ownReason } from "./breeding-words";
import { ParentSlot } from "./parent-slot";

const factsOf = ({ own }: PetChoice): string =>
	[own.name, petGenderText(own.gender), `Level ${own.level}`]
		.filter(Boolean)
		.join(", ");

/** Every pet of the player, with why it can't breed now. */
const firstChoices = (pets: PetsResponse): PetChoice[] => {
	const now = new Date();
	return petChoices(pets).map((choice) => ({
		...choice,
		blocked: blockedBy(ownReason(choice.own, now), choice.own),
	}));
};

const partnerChoices = (partners: readonly PetPartner[]): PetChoice[] =>
	partners.map(({ pet, reason }) => ({
		...choiceOf(pet),
		blocked: blockedBy(reason, pet),
	}));

/** The price, the wait, and the button that pays. */
function Pay({
	odds,
	parents,
	ready,
}: {
	odds: PetBreedingOddsResponse;
	parents: readonly [OwnPet, OwnPet];
	/** Both pets can breed now. */
	ready: boolean;
}) {
	const breed = useBreedPets();
	const refresh = useInvalidateInventory();
	return (
		<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
			<Button
				busy={breed.isPending || breed.isSuccess}
				disabled={!ready}
				onClick={() =>
					breed.mutate(
						{ petIds: parents.map(({ id }) => id), price: odds.price },
						{ onError: refresh }
					)
				}
			>
				<HeartIcon />
				Breed for {formatCreditsFull(odds.price)}
			</Button>
			<span className="text-muted-foreground text-xs">
				The egg can hatch after {odds.hours / 24} days
			</span>
		</div>
	);
}

/** What the young of these two can be, and the button. */
function Litter({
	parents,
	ready,
}: {
	parents: readonly [OwnPet, OwnPet];
	ready: boolean;
}) {
	const odds = useBreedingOdds(parents[0].id, parents[1].id);
	if (!odds.data) {
		return odds.error ? (
			<QueryError
				error={odds.error}
				onRetry={() => odds.refetch()}
				title="Couldn't load the odds"
			/>
		) : (
			<Skeleton className="h-48 w-full" />
		);
	}
	return (
		<section className="space-y-4 rounded-2xl bg-card p-4">
			<h2 className="font-semibold text-sm">Their young</h2>
			<BreedingOdds names={parents.map(nameOf)} odds={odds.data} />
			<Pay odds={odds.data} parents={parents} ready={ready} />
		</section>
	);
}

/** What stands in the place of the first pet while there is none to show. */
function FirstPetHint({
	partners,
	picked,
}: {
	partners: ReturnType<typeof usePetPartners>;
	picked: boolean;
}) {
	if (partners.error) {
		return (
			<QueryError
				error={partners.error}
				onRetry={() => partners.refetch()}
				title="Couldn't load this pet"
			/>
		);
	}
	return picked ? (
		<Skeleton className="h-14 w-full" />
	) : (
		<p className="text-muted-foreground text-sm">
			A grown pet that is fed and does not rest.
		</p>
	);
}

type Picking = "first" | "partner" | null;

/** The list to pick the first pet or its partner from. */
function PairDialog({
	listed,
	onClose,
	onPick,
	pets,
	picked,
	picking,
}: {
	listed: readonly PetPartner[];
	onClose: () => void;
	onPick: (id: string) => void;
	pets: PetsResponse;
	picked: string | null;
	picking: Picking;
}) {
	const partner = picking === "partner";
	return (
		<ItemPickerDialog
			defaultSort="given"
			doneLabel="Close"
			footer={
				picking === "first" && pets.pages > 1
					? "These are your highest level pets. For another one, open that pet and press Breed."
					: null
			}
			items={partner ? partnerChoices(listed) : firstChoices(pets)}
			meta={factsOf}
			onOpenChange={(open) => {
				if (!open) {
					onClose();
				}
			}}
			onToggle={({ id }) => onPick(id)}
			open={picking !== null}
			picked={picked ? [picked] : []}
			title={partner ? "Pick a partner" : "Pick a pet"}
		/>
	);
}

function Pair({ petId, pets }: { petId: string | null; pets: PetsResponse }) {
	const [firstId, setFirstId] = useState(petId);
	const [partnerId, setPartnerId] = useState<string | null>(null);
	const [picking, setPicking] = useState<Picking>(null);
	const partners = usePetPartners(firstId);
	const first = firstId ? (partners.data?.pet ?? null) : null;
	const listed = first ? (partners.data?.partners ?? []) : [];
	const partner = listed.find(({ pet }) => pet.id === partnerId);
	const pick = (id: string) => {
		if (picking === "first") {
			setFirstId(id);
			setPartnerId(null);
		} else {
			setPartnerId(id);
		}
		setPicking(null);
	};
	const other = first?.gender === "female" ? "male" : "female";
	return (
		<div className="space-y-4">
			<div className="grid items-start gap-4 md:grid-cols-2">
				<ParentSlot
					foods={pets.foods}
					onPick={() => setPicking("first")}
					own={first}
					reason={partners.data?.reason ?? null}
					title="First pet"
				>
					<FirstPetHint partners={partners} picked={firstId !== null} />
				</ParentSlot>
				<ParentSlot
					foods={pets.foods}
					onPick={listed.length > 0 ? () => setPicking("partner") : undefined}
					own={partner?.pet ?? null}
					reason={partner?.reason ?? null}
					title="Partner"
				>
					<p className="text-muted-foreground text-sm">
						{first && listed.length === 0
							? `You have no ${other} pet yet. A pair is one female and one male.`
							: "A pet of the other gender that is not family."}
					</p>
				</ParentSlot>
			</div>
			{first && partner ? (
				<Litter
					key={`${first.id}-${partner.pet.id}`}
					parents={[first, partner.pet]}
					ready={partners.data?.reason === null && partner.reason === null}
				/>
			) : null}
			<PairDialog
				listed={listed}
				onClose={() => setPicking(null)}
				onPick={pick}
				pets={pets}
				picked={picking === "partner" ? partnerId : firstId}
				picking={picking}
			/>
		</div>
	);
}

/** Choose a pair, from the pet the player came from when there is one. */
export function PairPicker({ petId }: { petId: string | null }) {
	const pets = useOwnPets();
	if (pets.data) {
		return pets.data.total === 0 ? (
			<NoPetYet />
		) : (
			<Pair petId={petId} pets={pets.data} />
		);
	}
	return pets.error ? (
		<QueryError
			error={pets.error}
			onRetry={() => pets.refetch()}
			title="Couldn't load your pets"
		/>
	) : (
		<Skeleton className="h-64 w-full" />
	);
}
