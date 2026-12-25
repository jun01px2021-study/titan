"use client";

// The picker of a TF2 slot on the loadout page (#1726): the backpack of the
// TF2 builder with everything TF2 has, and for a weapon slot the weapons the
// player kept in MvM. A pick is saved at once; the picker stays open for its
// quality, skin, effect, paint and the rest. A chunk of its own, loaded on the
// first press of a slot; on a phone it is a drawer.

import type { WeaponCounts } from "@hype/contracts/tf2-creations/active";
import type { WeaponClass, WeaponCopy } from "@hype/contracts/weapon-loadout";
import type { ClassCatalog, TfClass } from "@hype/tf-stage";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@hype/ui/components/tabs";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";

import { SKULLET_BLOCK, SkeletonOf } from "@/components/site/skullet";
import { Backpack } from "@/components/tf2/backpack";
import { SAMPLE_CATALOG } from "@/components/tf2/backpack-sample";
import { CatalogFailed } from "@/components/tf2/catalog-failed";
import { kitEntry, sameItem } from "@/components/tf2/gold-items";
import { wornName } from "@/components/tf2/item-quality";
import {
	isWeaponSlot,
	type Kit,
	type KitItem,
	SLOTS,
	type SlotId,
	slotKind,
	type WeaponSlot,
} from "@/components/tf2/loadout-kit";
import { PickDetails } from "@/components/tf2/pick-details";
import { TauntPlace } from "@/components/tf2/taunt-place";
import { isTauntSlot, type TauntSlot } from "@/components/tf2/taunt-slots";
import type { TauntsState } from "@/components/tf2/use-kit-catalog";

import { SpreadPanel } from "./spread/spread-panel";
import { SpreadRow } from "./spread/spread-row";

/* The kept weapons bring the site's item picker: a chunk of its own. */
const KeptWeapons = dynamic(
	() => import("@/components/tf2/kept-weapons").then((m) => m.KeptWeapons),
	{
		loading: () => <div className="h-40 rounded-lg" {...SKULLET_BLOCK} />,
		ssr: false,
	}
);

/** What an item of each kind can have, for the place its choices go. */
const HINTS = {
	cosmetic:
		"Pick a hat to set its quality, Unusual effect, paint, style and spells.",
	taunt:
		"Pick a taunt to set its quality and Unusual effect. The Titan taunts you own are in the list too.",
	weapon:
		"Pick a weapon to set its quality, Strange Parts, skin, killstreak, Australium, Festive and spells.",
} as const;
const WATCH_HINT = "Pick a watch to set its quality.";

interface PickerProps {
	/** Null while the class's item list loads. */
	catalog: ClassCatalog | null;
	cls: WeaponClass;
	/** What the player's Strange weapons counted. */
	counts: WeaponCounts | undefined;
	/** How many kept weapons fit the slot. */
	keptCount: number;
	/** The kept weapon in use here, or null. */
	keptInUse: WeaponCopy | null;
	kit: Kit;
	/** How the list of the open slot is doing. */
	listState: TauntsState;
	/** Puts a taunt in another slot; what was there takes its place. */
	onMove: (catalog: ClassCatalog, from: TauntSlot, to: TauntSlot) => void;
	/** Undefined empties the slot. */
	onPick: (catalog: ClassCatalog, pick: KitItem | undefined) => void;
	preset: number;
	slot: SlotId;
}

interface ListProps extends PickerProps {
	/** Opens the choice of classes, with these ticked. */
	onSpread: (ticked: TfClass[]) => void;
}

/** The item as its slot names it. */
function nameOf(catalog: ClassCatalog | null, item: KitItem): string {
	const entry = catalog && kitEntry(catalog, item);
	return entry ? wornName(item, entry.n) : "The item";
}

export function Tf2SlotPicker({
	note,
	onClose,
	open,
	...picker
}: PickerProps & {
	/** When a pick is worn. */
	note: string;
	onClose: () => void;
	open: boolean;
}) {
	const { catalog, cls, kit, preset, slot } = picker;
	const [spread, setSpread] = useState<{
		slot: SlotId;
		ticked: TfClass[];
	} | null>(null);
	const name = SLOTS.find(({ id }) => id === slot)?.name ?? slot;
	const item = kit[slot];
	// The choice of classes is of the item in the slot it was opened from.
	const choosing = item && spread?.slot === slot ? { item, ...spread } : null;
	const about = choosing
		? "Each class gets it with this look: paint, effect, spells and all."
		: note;
	const lists: ListProps = {
		...picker,
		onSpread: (ticked) => setSpread({ slot, ticked }),
	};
	return (
		<Dialog
			onOpenChange={(next) => {
				if (!next) {
					setSpread(null);
					onClose();
				}
			}}
			open={open}
		>
			<DialogContent className="gap-3 sm:max-w-5xl md:flex md:h-[min(85dvh,48rem)] md:flex-col">
				<DialogHeader className="gap-2 bg-popover pb-1">
					<DialogTitle>
						{choosing
							? `${nameOf(catalog, choosing.item)} on more classes`
							: `${cls.name}: ${name}`}
					</DialogTitle>
					<DialogDescription>{about}</DialogDescription>
				</DialogHeader>
				{/* It stays while the classes are chosen, with its search. */}
				<div
					className="-mx-1 min-w-0 px-1 md:min-h-0 md:flex-1 md:overflow-y-auto md:overscroll-contain"
					hidden={choosing !== null}
				>
					{isWeaponSlot(slot) ? (
						<WeaponLists {...lists} slot={slot} />
					) : (
						<ItemList {...lists} />
					)}
				</div>
				{choosing ? (
					<SpreadPanel
						item={choosing.item}
						name={nameOf(catalog, choosing.item)}
						onBack={() => setSpread(null)}
						preset={preset}
						slot={slot}
						start={choosing.ticked}
					/>
				) : (
					<DialogFooter className="flex-row justify-end">
						<DialogClose render={<Button />}>Done</DialogClose>
					</DialogFooter>
				)}
			</DialogContent>
		</Dialog>
	);
}

/** A weapon slot has two lists: all of TF2, and the Titan inventory. */
function WeaponLists(picker: ListProps & { slot: WeaponSlot }) {
	const { cls, keptCount, keptInUse, preset, slot } = picker;
	return (
		<Tabs
			className="gap-4"
			defaultValue={keptInUse ? "kept" : "all"}
			key={slot}
		>
			<TabsList aria-label="Weapons to pick from">
				<TabsTrigger value="all">All of TF2</TabsTrigger>
				<TabsTrigger value="kept">Titan inventory ({keptCount})</TabsTrigger>
			</TabsList>
			<TabsContent value="all">
				<ItemList {...picker} />
			</TabsContent>
			<TabsContent value="kept">
				{keptCount > 0 ? (
					<KeptWeapons cls={cls.id} preset={preset} slot={slot} />
				) : (
					<WhereToFind className={cls.name} />
				)}
			</TabsContent>
		</Tabs>
	);
}

/** Everything TF2 has for the slot, and what the picked item can have. */
function ItemList({
	catalog,
	cls,
	counts,
	keptInUse,
	kit,
	listState,
	onMove,
	onPick,
	onSpread,
	preset,
	slot,
}: ListProps) {
	const saved = kit[slot];
	return (
		<div className="space-y-3">
			{keptInUse ? (
				<p className="text-pretty text-muted-foreground text-sm">
					You hold {keptInUse.name} from your Titan inventory. Pick one here to
					hold it instead.
				</p>
			) : null}
			<SkeletonOf
				data={listState === "loading" ? null : catalog}
				error={
					listState === "failed" || listState === "none" ? (
						<CatalogFailed slot={slot} />
					) : undefined
				}
				label="Opening the backpack"
				sample={SAMPLE_CATALOG}
			>
				{(items, isSample) => {
					// A kept weapon goes first: nothing in this list is in use then.
					const pick = isSample || keptInUse ? undefined : saved;
					const kind = slotKind(slot);
					return (
						<div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
							<Backpack
								catalog={items}
								counts={counts}
								// The search stays when an item moves to another slot.
								key={kind === "weapon" ? slot : kind}
								listClassName="max-h-[34dvh] md:max-h-[26rem]"
								onPick={(next) =>
									// The same weapon again keeps the look it had.
									onPick(
										items,
										next && saved && sameItem(next, saved) ? saved : next
									)
								}
								pick={pick}
								slot={slot}
								team="red"
							/>
							{pick ? (
								<div className="min-w-0 space-y-5">
									<PickDetails
										catalog={items}
										cls={cls.id}
										counts={counts}
										onChange={(next) => onPick(items, next)}
										pick={pick}
										slot={slot}
										team="red"
									/>
									{isTauntSlot(slot) ? (
										<TauntPlace
											kit={kit}
											onMove={(to) => onMove(items, slot, to)}
											slot={slot}
										/>
									) : null}
									{slot === "pda2" ? null : (
										<SpreadRow
											cls={cls.id}
											item={pick}
											name={nameOf(items, pick)}
											onChoose={onSpread}
											preset={preset}
											slot={slot}
										/>
									)}
								</div>
							) : (
								<p className="hidden self-center text-pretty text-center text-muted-foreground text-sm lg:block">
									{slot === "pda2" ? WATCH_HINT : HINTS[kind]}
								</p>
							)}
						</div>
					);
				}}
			</SkeletonOf>
		</div>
	);
}

/** No kept weapon fits: where one comes from. */
function WhereToFind({ className }: { className: string }) {
	const link = "font-medium text-foreground underline underline-offset-4";
	return (
		<div className="space-y-1 text-sm">
			<p className="font-medium">
				Your Titan inventory has no weapon for this slot yet.
			</p>
			<p className="text-pretty text-muted-foreground">
				In{" "}
				<Link className={link} href="/servers">
					Mann vs. Machine
				</Link>
				, a robot sometimes drops its weapon. Play {className} and press your
				pickup key (H by default) at the weapon to keep it, or get one on the{" "}
				<Link className={link} href="/market?type=Weapon">
					market
				</Link>
				.
			</p>
		</div>
	);
}
