"use client";

import type { InventoryRow } from "@hype/contracts/inventory";
import type { OwnPet } from "@hype/contracts/pets/api";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Skeleton } from "@hype/ui/components/skeleton";
import { EggIcon } from "lucide-react";
import { useState } from "react";

import { useInvalidateInventory } from "@/components/inventory/hooks";
import { ItemTile } from "@/components/items/item-tile";
import { QueryError } from "@/components/site/query-state";
import { qualityTextColor } from "@/lib/name-color";

import { useHatchPet, usePetOdds } from "./pet-api";
import { PetFacts } from "./pet-facts";
import { PetOdds } from "./pet-odds";

/** The Hatch button is gone when the pet is there: its title is read next. */
const focusTitle = (title: HTMLHeadingElement | null) => title?.focus();

/** The pet that came out. */
function Hatched({ onClose, pet }: { onClose: () => void; pet: OwnPet }) {
	return (
		<>
			<DialogHeader>
				<DialogTitle className="outline-none" ref={focusTitle} tabIndex={-1}>
					You hatched a{" "}
					<span style={{ color: qualityTextColor(pet.rarity) }}>
						{pet.rarity} {pet.speciesName}
					</span>
				</DialogTitle>
				<DialogDescription>It is in your inventory.</DialogDescription>
			</DialogHeader>
			<div className="flex flex-wrap items-start gap-4">
				<ItemTile item={pet.item} size="lg" />
				<PetFacts className="min-w-0 flex-1" pet={pet} />
			</div>
			<DialogFooter>
				<Button onClick={onClose}>Done</Button>
			</DialogFooter>
		</>
	);
}

/** The published odds, and Hatch once they are on the screen. */
function BeforeHatch({
	egg,
	onCancel,
	onHatched,
	open,
}: {
	egg: InventoryRow;
	onCancel: () => void;
	onHatched: (pet: OwnPet) => void;
	open: boolean;
}) {
	const odds = usePetOdds(open);
	const hatch = useHatchPet(({ pet }) => onHatched(pet));
	return (
		<>
			<DialogHeader>
				<DialogTitle className="flex items-center gap-2">
					<EggIcon aria-hidden className="size-5" />
					Hatch a pet
				</DialogTitle>
				<DialogDescription>
					The egg is used up. This is what can come out.
				</DialogDescription>
			</DialogHeader>
			{odds.data ? <PetOdds odds={odds.data} /> : null}
			{odds.isPending ? <Skeleton className="h-72 w-full" /> : null}
			{odds.error && !odds.data ? (
				<QueryError
					error={odds.error}
					onRetry={() => odds.refetch()}
					title="Couldn't load the odds"
				/>
			) : null}
			<DialogFooter>
				<Button onClick={onCancel} variant="outline">
					Cancel
				</Button>
				<Button
					busy={hatch.isPending}
					disabled={!odds.data}
					onClick={() => hatch.mutate({ eggId: egg.id })}
				>
					<EggIcon />
					{hatch.isPending ? "Hatching…" : "Hatch"}
				</Button>
			</DialogFooter>
		</>
	);
}

/**
 * Hatching an egg (#1608). The inventory is read again when the window closes
 * and not before: the egg is gone then, and its card would take this window
 * with it.
 */
export function HatchDialog({
	egg,
	onDone,
	onOpenChange,
	open,
}: {
	egg: InventoryRow;
	/** After the pet was seen (the egg is gone). */
	onDone: () => void;
	onOpenChange: (open: boolean) => void;
	open: boolean;
}) {
	const [pet, setPet] = useState<OwnPet | null>(null);
	const refresh = useInvalidateInventory();
	const change = (next: boolean) => {
		onOpenChange(next);
		if (!next && pet) {
			onDone();
			refresh();
		}
	};
	return (
		<Dialog onOpenChange={change} open={open}>
			<DialogContent className="sm:max-w-lg">
				{pet ? (
					<Hatched onClose={() => change(false)} pet={pet} />
				) : (
					<BeforeHatch
						egg={egg}
						onCancel={() => change(false)}
						onHatched={setPet}
						open={open}
					/>
				)}
			</DialogContent>
		</Dialog>
	);
}
