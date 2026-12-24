"use client";

// The picker of a TF2 slot on the loadout page (#1726): the backpack of the
// TF2 builder with everything TF2 has, and for a weapon slot the weapons the
// player kept in MvM. A pick is saved at once; the picker stays open for its
// skin, effect, paint and the rest. A chunk of its own, loaded on the first
// press of a slot; on a phone it is a drawer.

import type { WeaponClass, WeaponCopy } from "@hype/contracts/weapon-loadout";
import type { ClassCatalog } from "@hype/tf-stage";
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
import { cn } from "@hype/ui/lib/utils";
import dynamic from "next/dynamic";
import Link from "next/link";

import { SKULLET_BLOCK, SkeletonOf } from "@/components/site/skullet";
import { Backpack } from "@/components/tf2/backpack";
import { SAMPLE_CATALOG } from "@/components/tf2/backpack-sample";
import { sameItem } from "@/components/tf2/gold-items";
import {
	isCosmeticSlot,
	isWeaponSlot,
	type Kit,
	type KitItem,
	SLOTS,
	type SlotId,
	slotKind,
	type WeaponSlot,
} from "@/components/tf2/loadout-kit";
import { CatalogFailed, PickDetails } from "@/components/tf2/pick-details";
import type { TauntsState } from "@/components/tf2/use-catalog";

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
	cosmetic: "Pick a hat to set its Unusual effect, paint, style and spells.",
	taunt: "Pick a taunt to set its Unusual effect.",
	weapon:
		"Pick a weapon to set its skin, killstreak, Australium, Festive and spells.",
} as const;

interface PickerProps {
	/** Null while the class's item list loads. */
	catalog: ClassCatalog | null;
	cls: WeaponClass;
	/** How many kept weapons fit the slot. */
	keptCount: number;
	/** The kept weapon in use here, or null. */
	keptInUse: WeaponCopy | null;
	kit: Kit;
	/** How the list of the open slot is doing. */
	listState: TauntsState;
	/** Undefined empties the slot. */
	onPick: (catalog: ClassCatalog, pick: KitItem | undefined) => void;
	preset: number;
	slot: SlotId;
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
	const { cls, slot } = picker;
	const name = SLOTS.find(({ id }) => id === slot)?.name ?? slot;
	return (
		<Dialog
			onOpenChange={(next) => {
				if (!next) {
					onClose();
				}
			}}
			open={open}
		>
			<DialogContent className="gap-3 sm:max-w-5xl md:flex md:h-[min(85dvh,48rem)] md:flex-col">
				<DialogHeader className="gap-2 bg-popover pb-1">
					<DialogTitle>
						{cls.name}: {name}
					</DialogTitle>
					<DialogDescription>{note}</DialogDescription>
				</DialogHeader>
				<div className="-mx-1 min-w-0 px-1 md:min-h-0 md:flex-1 md:overflow-y-auto md:overscroll-contain">
					{isWeaponSlot(slot) ? (
						<WeaponLists {...picker} slot={slot} />
					) : (
						<ItemList {...picker} />
					)}
				</div>
				<DialogFooter className="flex-row justify-end">
					<DialogClose render={<Button />}>Done</DialogClose>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

/** A weapon slot has two lists: all of TF2, and what was kept in MvM. */
function WeaponLists(picker: PickerProps & { slot: WeaponSlot }) {
	const { cls, keptCount, keptInUse, preset, slot } = picker;
	return (
		<Tabs
			className="gap-4"
			defaultValue={keptInUse ? "kept" : "all"}
			key={slot}
		>
			<TabsList aria-label="Weapons to pick from">
				<TabsTrigger value="all">All of TF2</TabsTrigger>
				<TabsTrigger value="kept">Kept from MvM ({keptCount})</TabsTrigger>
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
	keptInUse,
	kit,
	listState,
	onPick,
	slot,
}: PickerProps) {
	const saved = kit[slot];
	const split = slot !== "pda2";
	return (
		<div className="space-y-3">
			{keptInUse ? (
				<p className="text-pretty text-muted-foreground text-sm">
					You hold {keptInUse.name}, a weapon you kept. Pick one here to hold it
					instead.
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
					return (
						<div
							className={cn(
								"grid gap-5",
								split && "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
							)}
						>
							<Backpack
								catalog={items}
								// The search stays when a cosmetic moves to another slot.
								key={isCosmeticSlot(slot) ? "cosmetic" : slot}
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
							{split && pick ? (
								<div className="min-w-0 space-y-5">
									<PickDetails
										catalog={items}
										cls={cls.id}
										onChange={(next) => onPick(items, next)}
										pick={pick}
										slot={slot}
										team="red"
									/>
								</div>
							) : null}
							{split && !pick ? (
								<p className="hidden self-center text-pretty text-center text-muted-foreground text-sm lg:block">
									{HINTS[slotKind(slot)]}
								</p>
							) : null}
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
			<p className="font-medium">You have no kept weapon for this slot yet.</p>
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
