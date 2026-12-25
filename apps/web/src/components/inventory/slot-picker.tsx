"use client";

import { plainText } from "@hype/contracts/colour-codes";
import { itemTypeName } from "@hype/contracts/item-type-names";
import { MEDAL_ITEM_TYPE } from "@hype/contracts/medal-items";
import { MENTION_SOUND_SLOT_ID } from "@hype/contracts/mention-sounds";
import {
	isMiniHatType,
	MINI_HAT_SLOT_IDS,
} from "@hype/contracts/mini-hat-type";
import { PET_SLOT_ID } from "@hype/contracts/pets";
import { petLines } from "@hype/contracts/pets/words";
import { unusualLine } from "@hype/contracts/unusual-effects";
import { WORN_MEDAL_SLOT_ID } from "@hype/contracts/worn-medals";
import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { CircleSlashIcon, ShuffleIcon } from "lucide-react";
import Link from "next/link";

import { ItemPickerDialog } from "@/components/items/picker/item-picker";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { PRESETS } from "./constants";
import { INVENTORY_KEY } from "./hooks";
import type { SlotChange } from "./loadout-changes";
import { EMPTY_POOL_WARNING } from "./loadout-slot-tile";
import { MentionSoundChoices } from "./mention-sound-choices";
import type { InventoryRow, LoadoutSlotView } from "./types";
import { useSaveSlots } from "./use-loadout";

/** Slots that take the one copy you pick, never a random favourite. */
const PICKED_SLOTS: readonly number[] = [
	PET_SLOT_ID,
	WORN_MEDAL_SLOT_ID,
	...MINI_HAT_SLOT_IDS,
];

/**
 * Empty slot and Random item (not in PICKED_SLOTS), above the search like the
 * items' own tiles.
 */
function SlotChoices({
	noFavourites,
	onChange,
	random,
	tip,
}: {
	noFavourites: boolean;
	onChange: (body: SlotChange["body"]) => void;
	random: boolean;
	tip?: string;
}) {
	return (
		<div className="flex flex-col gap-1.5">
			{tip ? <p className="text-sm">{tip}</p> : null}
			<div className="grid grid-cols-2 gap-2">
				<Button onClick={() => onChange(null)} variant="outline">
					<CircleSlashIcon aria-hidden="true" />
					Empty slot
				</Button>
				{random ? (
					<Button onClick={() => onChange({ random: true })} variant="outline">
						<ShuffleIcon aria-hidden="true" />
						Random item
					</Button>
				) : null}
			</div>
			{random ? (
				<p className="text-muted-foreground text-xs">
					Random item picks one of your favourite items that fit this slot, and
					again every time you connect.
					{noFavourites ? (
						<span className="text-warning"> {EMPTY_POOL_WARNING}</span>
					) : null}
				</p>
			) : null}
		</div>
	);
}

/** What tells two tiles of one item apart, under its name (#1621). */
const lineOf = (row: InventoryRow): string | null =>
	[
		row.level ? `Level ${row.level}` : "",
		...(row.pet ? petLines(row.pet) : []),
		// Each hat is a copy of its own, and only its effect tells two apart.
		row.unusual && isMiniHatType(row.type) ? unusualLine(row.unusual) : "",
		row.favourite ? "Favourite" : "",
	]
		.filter(Boolean)
		.join(", ") || null;

/**
 * "Select item to equip" for one loadout slot (#158, #937): the site's
 * shared item picker with search, filters and sort, plus Empty slot and
 * Random item. A tap closes it with the item in its
 * slot; the save follows (`useSaveSlots`). A chunk of its own: loadout-manager.tsx
 * loads it when a slot is first pressed.
 */
export function SlotPicker({
	target,
	onClose,
}: {
	target: {
		preset: number;
		slot: LoadoutSlotView;
		/** How the slot is used in game, above the choices. */
		tip?: string;
	} | null;
	onClose: () => void;
}) {
	const category = target?.slot.category ?? "";
	const options = useQuery({
		enabled: Boolean(target),
		queryFn: () =>
			api.get<{ items: InventoryRow[] }>("/api/inventory/loadout/options", {
				category,
			}),
		queryKey: [...INVENTORY_KEY, "loadout-options", category],
	});

	// A medal in the Badge slot's list is worn as itself, never at random.
	const favourites = options.data
		? new Set(
				options.data.items
					.filter((row) => row.favourite && row.type !== MEDAL_ITEM_TYPE)
					.map((row) => row.itemId)
			).size
		: null;

	const save = useSaveSlots(([slot]) => {
		if (slot?.random && slot.poolSize === 0) {
			toast.warning(EMPTY_POOL_WARNING);
		} else if (slot?.random && slot.rolled) {
			toast.success(
				`Random Item: ${slot.rolled.quality} ${plainText(slot.rolled.name)} for now`
			);
		}
	});
	const apply = (change: Omit<SlotChange, "slot">) => {
		if (target) {
			const { preset, slot } = target;
			save.mutate({ changes: [{ ...change, slot }], preset });
			onClose();
		}
	};
	const kind = itemTypeName(category);
	const holds = Boolean(target?.slot.item || target?.slot.random);
	/** A free sound plays while the slot is empty. */
	const pickFreeSound = () =>
		holds ? apply({ body: null, poolSize: favourites }) : onClose();

	return (
		<ItemPickerDialog
			// The server's order: Unusual copies first, then the rarest (#1724).
			defaultSort="given"
			description={
				target
					? `${target.slot.label} · Preset ${PRESETS[target.preset]}`
					: null
			}
			doneLabel="Close"
			empty={
				<p className="text-muted-foreground text-sm">
					{target?.slot.slot === PET_SLOT_ID ? (
						<>
							You have no pet yet. Hatch one from a{" "}
							<Link
								className="underline underline-offset-2"
								href="/shop?q=Pet+Egg"
							>
								Pet Egg
							</Link>
							.
						</>
					) : (
						`You do not own any ${kind} items.`
					)}
				</p>
			}
			error={options.error}
			items={options.data?.items}
			loading={options.isPending}
			meta={lineOf}
			onOpenChange={(open) => (open ? null : onClose())}
			onRetry={() => options.refetch()}
			onToggle={(row) =>
				apply({
					body: { inventoryId: row.id },
					item: row,
					itemId: row.itemId,
					serial: row.serial,
				})
			}
			open={Boolean(target)}
			picked={[]}
			remember="loadout-item"
			title="Select item to equip"
			toolbar={
				<>
					{target?.slot.slot === MENTION_SOUND_SLOT_ID ? (
						<MentionSoundChoices inUse={!holds} onPick={pickFreeSound} />
					) : null}
					<SlotChoices
						noFavourites={favourites === 0}
						onChange={(body) => apply({ body, poolSize: favourites })}
						random={target ? !PICKED_SLOTS.includes(target.slot.slot) : true}
						tip={target?.tip}
					/>
				</>
			}
		/>
	);
}
