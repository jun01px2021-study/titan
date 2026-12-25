"use client";

import { hasRole } from "@hype/auth/role-rank";
import type { InventoryRow } from "@hype/contracts/inventory";
import {
	PET_EGG_ITEM_TYPE,
	PET_FOOD_ITEM_TYPE,
	PET_ITEM_TYPE,
	petsShownTo,
} from "@hype/contracts/pets";
import { petFoodOf } from "@hype/contracts/pets/care";
import { isPetTitleItemType } from "@hype/contracts/pets/title-item";
import { EggIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";

import { ToolCard } from "@/components/tool-items/tool-cards";
import { useFlags } from "@/hooks/use-flags";
import { useMe } from "@/hooks/use-me";
import { roleOf } from "@/lib/staff-role";

import { EggOddsNote } from "./egg-odds-note";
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
		<div className="space-y-3">
			<p className="text-muted-foreground text-sm">
				You must be 18 or older to hatch an egg.
			</p>
			<EggOddsNote type={item.type} />
		</div>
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

/** An item that is used from the window of a pet. */
function OnAPet({ what }: { what: string }) {
	return (
		<p className="text-muted-foreground text-sm">
			Open one of{" "}
			<Link
				className="underline underline-offset-2"
				href={`/inventory/me?category=${PET_ITEM_TYPE}` as Route}
			>
				your pets
			</Link>{" "}
			{what}. No pet yet? Hatch one from a Pet Egg.
		</p>
	);
}

/** What the owner of a pet, an egg, a food or a pet title can do with it. */
export function PetActions(props: PetPanelProps) {
	const { item } = props;
	if (item.pet) {
		return <PetCare item={item} pet={item.pet} />;
	}
	if (item.type === PET_EGG_ITEM_TYPE) {
		return <EggCard {...props} />;
	}
	if (item.type === PET_FOOD_ITEM_TYPE && petFoodOf(item.function)) {
		return <OnAPet what="to feed it" />;
	}
	return isPetTitleItemType(item.type) ? (
		<OnAPet what="to put this title over its head" />
	) : null;
}

/**
 * The pet part of the item window (#1608), for staff only until pets are
 * public. Someone else's egg shows its odds only.
 */
export function PetPanel(props: PetPanelProps) {
	const { data: me } = useMe();
	if (!petsShownTo(hasRole(roleOf(me), "mod"))) {
		return null;
	}
	return props.owned ? (
		<PetActions {...props} />
	) : (
		<EggOddsNote type={props.item.type} />
	);
}
