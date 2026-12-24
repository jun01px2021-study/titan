"use client";

import type { InventoryRow } from "@hype/contracts/inventory";
import {
	PET_EGG_ITEM_TYPE,
	PET_FOOD_ITEM_TYPE,
	PETS_PUBLIC,
} from "@hype/contracts/pets";
import { petFoodOf } from "@hype/contracts/pets/care";
import { EggIcon } from "lucide-react";
import { useState } from "react";

import { ToolCard } from "@/components/tool-items/tool-cards";
import { useFlags } from "@/hooks/use-flags";

import { HatchDialog } from "./hatch-dialog";
import { PetCare } from "./pet-care";

interface PetPanelProps {
	item: InventoryRow;
	onDone: () => void;
	owned: boolean;
}

/** An egg you own. Players under 18 cannot hatch one, as with a chest. */
function EggCard({ item, onDone }: PetPanelProps) {
	const [open, setOpen] = useState(false);
	const { minor } = useFlags();
	return minor ? (
		<p className="text-muted-foreground text-sm">
			You must be 18 or older to hatch an egg.
		</p>
	) : (
		<ToolCard
			icon={<EggIcon aria-hidden className="size-5 shrink-0" />}
			name="Pet Egg"
			onUse={() => setOpen(true)}
			text="Hatch it to get a random pet. You see the odds first."
			use="See odds and hatch"
		>
			<HatchDialog
				egg={item}
				onDone={onDone}
				onOpenChange={setOpen}
				open={open}
			/>
		</ToolCard>
	);
}

/** What the owner of a pet, an egg or a food can do with it. */
export function PetActions(props: PetPanelProps) {
	const { item } = props;
	if (item.pet) {
		return <PetCare item={item} pet={item.pet} />;
	}
	if (item.type === PET_EGG_ITEM_TYPE) {
		return <EggCard {...props} />;
	}
	return item.type === PET_FOOD_ITEM_TYPE && petFoodOf(item.function) ? (
		<p className="text-muted-foreground text-sm">
			Open one of your pets to feed it.
		</p>
	) : null;
}

/** The pet part of the item window (#1608), off until pets are public. */
export const PetPanel = (props: PetPanelProps) =>
	PETS_PUBLIC && props.owned ? <PetActions {...props} /> : null;
