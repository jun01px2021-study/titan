"use client";

import type { InventoryRow } from "@hype/contracts/inventory";
import { PET_SLOT_ID } from "@hype/contracts/pets";
import type {
	OwnPet,
	PetFoodStock,
	PetsResponse,
} from "@hype/contracts/pets/api";
import {
	isPetFull,
	PET_FAVOURITE_BONUS,
	PET_FOOD_MAX,
} from "@hype/contracts/pets/care";
import type { PetCopyView } from "@hype/contracts/pets/copy-view";
import { Button } from "@hype/ui/components/button";
import { Progress } from "@hype/ui/components/progress";
import { Skeleton } from "@hype/ui/components/skeleton";
import { PenLineIcon, ShirtIcon, SparklesIcon, TagIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { loadoutName } from "@/components/inventory/equip-words";
import { useLoadout, useSaveSlots } from "@/components/inventory/use-loadout";
import { QueryError } from "@/components/site/query-state";
import { toast } from "@/lib/toast";

import { useFeedPet, useOwnPets } from "./pet-api";
import { PetLookDialog } from "./pet-look-dialog";
import { PetNameDialog } from "./pet-name-dialog";
import { PetTitleDialog, PetTitleWords } from "./pet-title-dialog";

/** How much one meal fills this pet. */
const mealFill = (food: PetFoodStock, favourite: boolean): number =>
	favourite ? (food.fill * (100 + PET_FAVOURITE_BONUS)) / 100 : food.fill;

function FoodRow({
	disabled,
	favourite,
	food,
	onFeed,
}: {
	disabled: boolean;
	favourite: boolean;
	food: PetFoodStock;
	onFeed: () => void;
}) {
	return (
		<li className="flex items-center gap-3 px-3 py-1.5 text-sm">
			<span className="min-w-0 flex-1">
				{food.name}
				<span className="block text-muted-foreground text-xs">
					You have {food.count}, fills {mealFill(food, favourite)}%
					{favourite ? ", its favourite" : ""}
				</span>
			</span>
			<Button
				aria-label={`Feed ${food.name}`}
				disabled={disabled}
				onClick={onFeed}
				size="sm"
				variant="outline"
			>
				Feed
			</Button>
		</li>
	);
}

/** How full the pet is, and a button for every food its owner has. */
export function PetFood({
	foods,
	own,
	petId,
}: {
	foods: readonly PetFoodStock[];
	/** Null for a pet that is not among the first hundred. */
	own: OwnPet | null;
	petId: string;
}) {
	const feed = useFeedPet(petId);
	const full = own !== null && isPetFull(own.food);
	const left = foods.filter((food) => food.count > 0);
	return (
		<div className="grid gap-2">
			{own ? (
				<div className="grid gap-1.5">
					<p className="flex justify-between gap-3 text-sm">
						Food
						<span className="text-muted-foreground tabular-nums">
							{own.food}%
						</span>
					</p>
					<Progress aria-label="Food" max={PET_FOOD_MAX} value={own.food} />
				</div>
			) : null}
			{full ? (
				<p className="text-muted-foreground text-xs">Your pet is full.</p>
			) : null}
			{left.length > 0 ? (
				<ul aria-label="Your pet food" className="rounded-lg bg-muted py-1">
					{left.map((food) => (
						<FoodRow
							disabled={full || feed.isPending}
							favourite={own?.favouriteFood === food.key}
							food={food}
							key={food.key}
							onFeed={() => feed.mutate({ food: food.key })}
						/>
					))}
				</ul>
			) : (
				<p className="text-muted-foreground text-xs">
					You have no pet food.{" "}
					<Link
						className="underline underline-offset-2"
						href="/shop?category=Pet+Food"
					>
						Get some in the shop
					</Link>
				</p>
			)}
		</div>
	);
}

/** Put this pet on in the loadout in use, or take it off. */
function WearButton({ item, worn }: { item: InventoryRow; worn: boolean }) {
	const loadout = useLoadout();
	const save = useSaveSlots((_answers, { changes, preset: saved }) =>
		toast.success(
			changes[0]?.body
				? `Your pet is on in ${loadoutName(saved)}`
				: `Your pet is off in ${loadoutName(saved)}`
		)
	);
	const preset = loadout.data?.activePreset ?? 0;
	const slot = loadout.data?.presets
		.find((one) => one.preset === preset)
		?.slots.find((one) => one.slot === PET_SLOT_ID);
	const wear = () => {
		if (slot) {
			const body = worn ? null : { inventoryId: item.id };
			save.mutate({
				changes: [{ body, item, itemId: item.itemId, slot }],
				preset,
			});
		}
	};
	if (loadout.error && !loadout.data) {
		return (
			<Button
				busy={loadout.isFetching}
				onClick={() => loadout.refetch()}
				size="sm"
				variant="outline"
			>
				Load your loadout again
			</Button>
		);
	}
	return (
		<Button
			busy={loadout.isPending || save.isPending}
			disabled={!slot}
			onClick={wear}
			size="sm"
			variant={worn ? "outline" : "default"}
		>
			<ShirtIcon />
			{worn ? "Take off" : "Put on"}
		</Button>
	);
}

const ownOf = (pets: PetsResponse, id: string): OwnPet | null =>
	pets.pets.find((pet) => pet.id === id) ??
	(pets.worn?.id === id ? pets.worn : null);

/** What an owner does with a pet (#1608): wear, name, title and feed it, and change its look (#366). */
export function PetCare({
	item,
	pet,
}: {
	item: InventoryRow;
	pet: PetCopyView;
}) {
	const pets = useOwnPets();
	const [looking, setLooking] = useState(false);
	const [naming, setNaming] = useState(false);
	const [titling, setTitling] = useState(false);
	if (pets.error && !pets.data) {
		return (
			<QueryError
				error={pets.error}
				onRetry={() => pets.refetch()}
				title="Couldn't load your pets"
			/>
		);
	}
	if (!pets.data) {
		return <Skeleton className="h-32 w-full" />;
	}
	const own = ownOf(pets.data, item.id);
	const { titles } = pets.data;
	const title = own?.title ?? titles.find(({ onPet }) => onPet === item.id);
	return (
		<div className="grid gap-3 rounded-lg bg-tint p-3">
			<div className="flex flex-wrap gap-2">
				<WearButton item={item} worn={pets.data.worn?.id === item.id} />
				<Button onClick={() => setNaming(true)} size="sm" variant="outline">
					<PenLineIcon />
					{pet.name ? "Change name" : "Give a name"}
				</Button>
				<Button onClick={() => setTitling(true)} size="sm" variant="outline">
					<TagIcon />
					{title ? "Change title" : "Give a title"}
				</Button>
				<Button onClick={() => setLooking(true)} size="sm" variant="outline">
					<SparklesIcon />
					Change look
				</Button>
			</div>
			{title ? (
				<p className="flex flex-wrap items-center gap-2 text-sm">
					<PetTitleWords colour={title.colour} text={title.text} />
					{title.unusual ? (
						<span className="text-muted-foreground text-xs">
							Unusual: {title.unusual.name}
						</span>
					) : null}
				</p>
			) : null}
			<PetFood foods={pets.data.foods} own={own} petId={item.id} />
			{looking ? <PetLookDialog onOpenChange={setLooking} open /> : null}
			{naming ? (
				<PetNameDialog
					name={pet.name}
					onOpenChange={setNaming}
					open
					petId={item.id}
					speciesName={pet.speciesName}
				/>
			) : null}
			{titling ? (
				<PetTitleDialog
					onOpenChange={setTitling}
					open
					own={own}
					petId={item.id}
					speciesName={pet.speciesName}
					titles={titles}
				/>
			) : null}
		</div>
	);
}
