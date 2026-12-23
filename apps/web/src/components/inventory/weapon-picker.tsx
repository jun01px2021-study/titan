"use client";

import {
	type WeaponClass,
	type WeaponCopy,
	weaponSlotLabel,
} from "@hype/contracts/weapon-loadout";
import { Button } from "@hype/ui/components/button";
import { SwordsIcon } from "lucide-react";

import { STAT_TONES, WEAPON_SOURCES } from "@/components/items/item-details";
import {
	ItemPickerDialog,
	type PickerItem,
} from "@/components/items/picker/item-picker";
import { WeaponWearLine } from "@/components/items/weapon-wear";

import { PRESETS } from "./constants";
import { weaponImage } from "./use-weapon-loadout";

interface WeaponItem extends PickerItem {
	copy: WeaponCopy;
}

/** Stat lines under a weapon; the rest is a count (all are in its hover card). */
const LINES = 3;

/** Wear, where it came from and what it does, in TF2's blue and red. */
export function WeaponFacts({ copy }: { copy: WeaponCopy }) {
	const stats = copy.stats ?? [];
	const shown = stats.slice(0, LINES);
	const rest = stats.length - shown.length;
	return (
		<span className="flex flex-col gap-1 text-[11px] leading-tight">
			<WeaponWearLine className="text-foreground" wear={copy.wear} />
			<span>{WEAPON_SOURCES[copy.source] ?? "From MvM"}</span>
			{shown.map((line) => (
				<span className={STAT_TONES[line.tone]} key={line.text}>
					{line.text}
				</span>
			))}
			{rest > 0 ? (
				<span>
					+{rest} more {rest === 1 ? "stat" : "stats"}
				</span>
			) : null}
		</span>
	);
}

/**
 * Picks the weapon of one class slot: a tap uses it at once. On a phone the
 * dialog is a bottom drawer of half the screen (@hype/ui Dialog).
 */
export function WeaponPicker({
	cls,
	copies,
	current,
	onClose,
	onPick,
	preset,
	slot,
}: {
	cls: WeaponClass;
	/** The kept weapons that fit the slot. */
	copies: readonly WeaponCopy[];
	current: WeaponCopy | null;
	onClose: () => void;
	/** A copy, or null for the player's own TF2 weapon. */
	onPick: (inventoryId: string | null) => void;
	preset: number;
	/** The weapon slot being picked for; null while closed. */
	slot: number | null;
}) {
	const items: WeaponItem[] = copies.map((copy) => ({
		copy,
		id: copy.inventoryId,
		image: weaponImage(copy),
		itemId: copy.itemId,
		name: copy.name,
		quality: copy.quality,
		serial: copy.serial,
		type: "Custom Weapon",
		wear: copy.wear,
	}));
	return (
		<ItemPickerDialog<WeaponItem>
			defaultSort="rarity"
			description={`For preset ${PRESETS[preset]}. It takes the place of your TF2 weapon on Titan MvM servers.`}
			doneLabel="Close"
			items={items}
			meta={(item) => <WeaponFacts copy={item.copy} />}
			onOpenChange={(open) => (open ? undefined : onClose())}
			onToggle={({ id }) =>
				id === current?.inventoryId ? onClose() : onPick(id)
			}
			open={slot !== null}
			picked={current ? [current.inventoryId] : []}
			title={
				slot === null
					? cls.name
					: `${cls.name}: ${weaponSlotLabel(slot).toLowerCase()} weapon`
			}
			toolbar={
				current ? (
					<Button onClick={() => onPick(null)} size="sm" variant="outline">
						<SwordsIcon aria-hidden="true" />
						Use my TF2 weapon
					</Button>
				) : undefined
			}
		/>
	);
}
