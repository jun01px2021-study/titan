"use client";

import type { OwnPet, PetFoodStock } from "@hype/contracts/pets/api";
import type { PetNoPair, PetNotReady } from "@hype/contracts/pets/breeding";
import { petGenderText } from "@hype/contracts/pets/gender";
import { Button } from "@hype/ui/components/button";
import { PawPrintIcon } from "lucide-react";
import type { ReactNode } from "react";

import { ItemTile } from "@/components/items/item-tile";

import { PetFood } from "../pet-care";
import { choiceOf, nameOf } from "../pet-choice";
import { whyNot } from "./breeding-words";

/** One of the two parents: who it is, what stops it, and another one. */
export function ParentSlot({
	children,
	foods,
	onPick,
	own,
	reason,
	title,
}: {
	/** Shown while no pet is picked. */
	children: ReactNode;
	foods: readonly PetFoodStock[];
	/** Left out while there is nothing to pick from. */
	onPick: (() => void) | undefined;
	own: OwnPet | null;
	reason: PetNoPair | PetNotReady | null;
	title: string;
}) {
	return (
		<section className="space-y-3 rounded-2xl bg-card p-4">
			<h2 className="font-semibold text-sm">{title}</h2>
			{own ? (
				<div className="flex items-center gap-3">
					<ItemTile item={choiceOf(own)} size="sm" />
					<div className="min-w-0 flex-1">
						<p className="break-words font-semibold text-sm">{nameOf(own)}</p>
						<p className="text-muted-foreground text-xs">
							{petGenderText(own.gender)}, {own.rarity} {own.speciesName}
						</p>
						{reason ? (
							<p className="font-medium text-destructive text-xs">
								{whyNot(reason, own)}
							</p>
						) : null}
					</div>
				</div>
			) : (
				children
			)}
			{own && reason === "NOT_FED" ? (
				<PetFood foods={foods} own={own} petId={own.id} />
			) : null}
			{onPick ? (
				<Button onClick={onPick} size="sm" variant="outline">
					<PawPrintIcon />
					{own ? "Pick another pet" : "Pick a pet"}
				</Button>
			) : null}
		</section>
	);
}
