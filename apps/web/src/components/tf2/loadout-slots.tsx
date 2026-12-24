"use client";

// The slots of a class: three weapons, three cosmetics and a taunt. Pressing
// a slot opens it in the backpack; pressing a weapon slot also puts that
// weapon in the merc's hands. An empty slot is the player's own item in game.

import type { ClassCatalog, TeamId } from "@hype/tf-stage";
import { cn } from "@hype/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import type { ReactNode } from "react";
import { PictureLabel } from "@/components/core/picture-label";

import {
	Tf2EmptyTile,
	Tf2ItemTile,
	Tf2NameTile,
} from "@/components/items/tf2-item-tile";

import { kitEntry } from "./gold-items";
import { useItemLook } from "./item-look/use-item-look";
import { wornName, wornTone } from "./item-quality";
import { type Kit, type KitItem, type SlotId, slotKind } from "./loadout-kit";

/** Two rows on a phone, one from there up, by how many slots there are. */
const COLUMNS: Readonly<Record<number, string>> = {
	5: "grid-cols-3 sm:grid-cols-5",
	6: "grid-cols-3 sm:grid-cols-6",
	7: "grid-cols-4 sm:grid-cols-7",
	8: "grid-cols-4 sm:grid-cols-8",
};

/** What a slot shows in place of its pick (#1726): a kept weapon, which goes
 * first in game, or the player's own Steam item. */
export interface SlotStandIn {
	name: string;
	/** Under the name. */
	note?: ReactNode;
	picture: ReactNode;
	/** The item in words, for screen readers. */
	says: string;
}

export function LoadoutSlots({
	at,
	catalog,
	className,
	held,
	kit,
	onOpen,
	slots,
	standIns = {},
	team,
}: {
	/** The slot open in the backpack; null when none is. */
	at: SlotId | null;
	/** Null while the catalog loads. */
	catalog: ClassCatalog | null;
	className?: string;
	/** The weapon slot in the merc's hands. */
	held: SlotId;
	kit: Kit;
	onOpen: (slot: SlotId) => void;
	/** The slots his class has (slotsFor). */
	slots: readonly { id: SlotId; name: string }[];
	standIns?: Readonly<Partial<Record<SlotId, SlotStandIn>>>;
	/** The team shown, for the colour a team paint leaves. */
	team: TeamId;
}) {
	return (
		<fieldset
			aria-label="Slots"
			className={cn("grid min-w-0 gap-1", COLUMNS[slots.length], className)}
		>
			{slots.map(({ id, name }) => (
				<SlotButton
					catalog={catalog}
					held={id === held}
					key={id}
					name={name}
					onOpen={() => onOpen(id)}
					open={id === at}
					pick={kit[id]}
					slot={id}
					standIn={standIns[id]}
					team={team}
				/>
			))}
		</fieldset>
	);
}

/** An item as its slot shows it: a skinned weapon by its skin and a picked
 * quality in front, "Strange Night Owl Scattergun", with the skin's picture
 * when there is one. */
function useSlotItem(
	catalog: ClassCatalog | null,
	slot: SlotId,
	pick: KitItem | undefined
): { icon: string | undefined; name: string } | undefined {
	const { skins } = useItemLook(
		pick?.skin === undefined
			? null
			: { defindex: pick.defindex, kind: slotKind(slot) }
	);
	const item = pick && catalog ? kitEntry(catalog, pick) : undefined;
	if (!(item && pick)) {
		return;
	}
	const skin = skins.find(({ id }) => id === pick.skin);
	return {
		icon: skin?.picture ?? item.i,
		name: wornName(pick, item.n, skin?.name),
	};
}

/** A picked quality's colour on the item's name, mixed with the page's text
 * colour so it reads in every theme; the text colour itself without one. */
const nameColor = (pick: KitItem | undefined) =>
	pick?.quality && {
		color: `color-mix(in oklab, ${wornTone(pick)} 60%, var(--foreground))`,
	};

function SlotButton({
	catalog,
	held,
	name,
	onOpen,
	open,
	pick,
	slot,
	standIn,
	team,
}: {
	catalog: ClassCatalog | null;
	/** The weapon in the merc's hands. */
	held: boolean;
	name: string;
	onOpen: () => void;
	/** The slot open in the backpack. */
	open: boolean;
	pick: KitItem | undefined;
	slot: SlotId;
	standIn: SlotStandIn | undefined;
	team: TeamId;
}) {
	const item = useSlotItem(catalog, slot, pick);
	// A pick the item list has not named, or not yet, is still a pick.
	const picked = item?.name ?? (pick ? "TF2 item" : undefined);
	return (
		<button
			aria-pressed={open}
			className="group/slot flex min-w-0 flex-col gap-1.5 rounded-xl p-1.5 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring aria-pressed:bg-brand/15"
			onClick={onOpen}
			type="button"
		>
			<PictureLabel
				label={`${name}: ${standIn?.says ?? picked ?? "your own item"}${held ? ", in hand" : ""}`}
			>
				<span className="relative block">
					{standIn?.picture ?? (
						<SlotTile item={item} pick={pick} slotName={name} team={team} />
					)}
					{held ? (
						<span className="absolute top-1 left-1 rounded-md bg-foreground px-1.5 py-0.5 font-semibold text-[10px] text-background leading-none">
							In hand
						</span>
					) : null}
				</span>
				<span className="min-w-0">
					<span className="block truncate font-medium text-[11px] text-muted-foreground uppercase tracking-wide group-aria-pressed/slot:text-brand-text">
						{name}
					</span>
					<span
						className="block truncate font-medium text-sm"
						style={standIn ? undefined : nameColor(pick)}
					>
						{standIn?.name ?? picked ?? "Your own"}
					</span>
					{standIn?.note}
				</span>
			</PictureLabel>
		</button>
	);
}

function SlotTile({
	item,
	pick,
	slotName,
	team,
}: {
	item: { icon: string | undefined; name: string } | undefined;
	pick: KitItem | undefined;
	slotName: string;
	team: TeamId;
}) {
	if (item?.icon) {
		return (
			<Tf2ItemTile
				icon={item.icon}
				name={item.name}
				paint={pick?.paint}
				slot={slotName}
				team={team}
				tone={pick && wornTone(pick)}
			/>
		);
	}
	if (item) {
		return <Tf2NameTile name={item.name} />;
	}
	return (
		<Tf2EmptyTile>
			{pick ? null : <PlusIcon aria-hidden className="size-5" />}
		</Tf2EmptyTile>
	);
}
