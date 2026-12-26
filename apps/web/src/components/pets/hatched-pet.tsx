"use client";

// A pet that just came out of its egg, from a shop egg (#1997) or a bred
// one (#2017): the words over it, its picture and its facts.
import type { BulkDrop } from "@hype/contracts/bulk-jobs";
import type { PetCopyView } from "@hype/contracts/pets/copy-view";
import { cn } from "@hype/ui/lib/utils";

import { GotItems } from "@/components/inventory/got-items";
import {
	UnusualBehind,
	UnusualEffectLine,
} from "@/components/items/unusual-look";
import { qualityTextColor } from "@/lib/name-color";

import { articleOf } from "./hatch-moment";
import { useOwnPets } from "./pet-api";
import { PetFacts } from "./pet-facts";
import { PetPortrait } from "./pet-portrait";
import { PetWearButton } from "./pet-wear-button";

/** Skip is gone when the pet is there: the title is read next. */
export const focusTitle = (title: HTMLHeadingElement | null) => title?.focus();

/** "You hatched an Epic Seal". */
export function HatchedTitle({
	pet,
	unusual,
}: {
	pet: PetCopyView;
	unusual: BulkDrop["unusual"];
}) {
	return (
		<>
			You hatched {unusual ? "an Unusual" : articleOf(pet.rarity)}{" "}
			<span style={{ color: qualityTextColor(pet.rarity) }}>
				{pet.rarity} {pet.speciesName}
			</span>
		</>
	);
}

/** Put the new pet on, or see it in the inventory, right there (#2058). */
function PetButtons({
	copyId,
	item,
	onLeave,
}: {
	copyId: string;
	item: BulkDrop["item"];
	onLeave?: () => void;
}) {
	const pets = useOwnPets();
	return (
		<div className="flex flex-wrap gap-2 pt-1">
			<PetWearButton
				copyId={copyId}
				item={item}
				worn={pets.data?.worn?.id === copyId}
			/>
			{/* A pet has its own "Put on", so only the way to it comes from here. */}
			<GotItems
				items={[{ copyId: null, itemId: item.itemId }]}
				onLeave={onLeave}
				size="sm"
			/>
		</div>
	);
}

/** The only pet with all of its facts, or the rarest one of a batch. */
export function HatchedPet({
	alone,
	copyId,
	item,
	onLeave,
	pet,
	unusual,
}: {
	alone: boolean;
	copyId: string | undefined;
	item: BulkDrop["item"];
	/** Closes the window. */
	onLeave?: () => void;
	pet: PetCopyView;
	unusual: BulkDrop["unusual"];
}) {
	// On a phone the facts go under the picture: a long species name stays whole.
	return (
		<div className={cn("flex items-center gap-4", alone && "flex-wrap")}>
			<div className="relative isolate w-28 shrink-0 overflow-hidden rounded-lg bg-muted p-1 sm:w-36">
				<UnusualBehind unusual={unusual} />
				<PetPortrait item={item} pet={pet} />
			</div>
			{alone ? (
				<div className="min-w-56 flex-1 space-y-2">
					<UnusualEffectLine unusual={unusual} />
					<PetFacts pet={pet} />
					{copyId ? (
						<PetButtons copyId={copyId} item={item} onLeave={onLeave} />
					) : null}
				</div>
			) : (
				<div className="min-w-0 space-y-1">
					<p className="text-muted-foreground text-xs">Rarest of them all</p>
					<p
						className="font-medium"
						style={{ color: qualityTextColor(pet.rarity) }}
					>
						{pet.rarity} {pet.speciesName}
					</p>
					<UnusualEffectLine unusual={unusual} />
				</div>
			)}
		</div>
	);
}
