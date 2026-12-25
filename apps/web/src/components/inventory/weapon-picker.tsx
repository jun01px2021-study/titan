"use client";

import {
	type WeaponCopy,
	weaponSlotLabel,
} from "@hype/contracts/weapon-loadout";
import { Button } from "@hype/ui/components/button";
import { SwordsIcon } from "lucide-react";

import { heldTitle, WEAPON_SOURCES } from "@/components/items/item-details";
import { QualityTag } from "@/components/items/item-image";
import {
	ItemPicker,
	type PickerItem,
} from "@/components/items/picker/item-picker";
import { PickerGrid } from "@/components/items/picker/picker-grid";
import { weaponFromShort } from "@/components/items/weapon-from";
import { wearText } from "@/components/items/weapon-wear";
import { StatLines } from "@/components/tf2/stat-lines";

import { weaponImage } from "./use-weapon-loadout";

interface WeaponItem extends PickerItem {
	copy: WeaponCopy;
}

/** Stat lines under a weapon; the rest is a count (all are in its hover card). */
const LINES = 3;
const SMALL = "px-1.5 py-1 text-[11px] leading-tight";

/** Rarity, wear, where it came from and what it does, in TF2's blue and red. */
export function WeaponFacts({ copy }: { copy: WeaponCopy }) {
	const held = copy.held ?? [];
	return (
		<div className="flex flex-col gap-1 text-[11px] leading-tight">
			<QualityTag quality={copy.quality} />
			{copy.wear ? (
				<span className="text-foreground">{wearText(copy.wear)}</span>
			) : null}
			<span>
				{copy.from
					? weaponFromShort(copy.source, copy.from)
					: (WEAPON_SOURCES[copy.source] ?? "From MvM")}
			</span>
			<StatLines className={SMALL} max={LINES} stats={copy.stats ?? []} />
			{held.length > 0 ? (
				<>
					<span className="font-semibold text-foreground">
						{heldTitle(copy.tier)}
					</span>
					<StatLines
						className={SMALL}
						label={heldTitle(copy.tier)}
						max={LINES}
						stats={held}
					/>
				</>
			) : null}
		</div>
	);
}

/** More kept weapons than this come with the search and the filters. */
const FEW = 12;

/**
 * The kept weapons of one class slot, under the slots and next to the player
 * in 3D: the mouse on one puts it in their hands, a tap uses it at once, and
 * a tap on the one in use gives the slot back to the player's TF2 weapon.
 */
export function WeaponShelf({
	copies,
	current,
	onLook,
	onPick,
	slot,
}: {
	/** The kept weapons that fit the slot. */
	copies: readonly WeaponCopy[];
	current: WeaponCopy | null;
	/** The weapon under the mouse or the keyboard, or null. */
	onLook: (copy: WeaponCopy | null) => void;
	/** A copy, or null for the player's own TF2 weapon. */
	onPick: (inventoryId: string | null) => void;
	slot: number;
}) {
	const title = `${weaponSlotLabel(slot)} weapons in your Titan inventory`;
	const picked = current ? [current.inventoryId] : [];
	const shared = {
		items: copies.map(
			(copy): WeaponItem => ({
				copy,
				id: copy.inventoryId,
				image: weaponImage(copy),
				itemId: copy.itemId,
				name: copy.name,
				quality: copy.quality,
				serial: copy.serial,
				type: "Custom Weapon",
				wear: copy.wear,
			})
		),
		meta: (item: WeaponItem) => <WeaponFacts copy={item.copy} />,
		onLook: (item: WeaponItem | null) => onLook(item?.copy ?? null),
		onToggle: ({ id }: WeaponItem) =>
			onPick(id === current?.inventoryId ? null : id),
	};
	return (
		<fieldset aria-label={title} className="min-w-0 space-y-2">
			<div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
				<h4 className="font-medium text-sm">{title}</h4>
				{current ? (
					<Button onClick={() => onPick(null)} size="sm" variant="outline">
						<SwordsIcon aria-hidden="true" />
						Stop using it
					</Button>
				) : null}
			</div>
			{copies.length > FEW ? (
				<ItemPicker<WeaponItem>
					{...shared}
					className="h-96"
					defaultSort="rarity"
					picked={picked}
				/>
			) : (
				<PickerGrid<WeaponItem>
					{...shared}
					className="max-h-80 overflow-y-auto p-0.5"
					picked={new Set(picked)}
				/>
			)}
		</fieldset>
	);
}
