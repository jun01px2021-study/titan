"use client";

// The weapons of a loadout preset (#1349): per class, the primary, secondary
// and melee are the player's own TF2 weapons, or those of the TF2 loadout they
// use in game (#1726), unless they pick a weapon they kept in MvM there. The
// game server gives the picked ones on spawn and at a
// resupply locker. The player stands next to the slots in 3D and holds the
// weapon of the chosen one (#1642).

import {
	LOADOUT_WEAPON_SLOTS,
	WEAPON_CLASSES,
	type WeaponClass,
	type WeaponClassId,
	type WeaponCopy,
	type WeaponLoadout as WeaponLoadoutData,
	weaponSlotLabel,
} from "@hype/contracts/weapon-loadout";
import { cn } from "@hype/ui/lib/utils";
import { SwordsIcon } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { QualityTag } from "@/components/items/item-image";
import { ItemTile } from "@/components/items/item-tile";
import { Tf2ItemTile } from "@/components/items/tf2-item-tile";
import { WeaponWearLine, wearText } from "@/components/items/weapon-wear";
import { QueryError } from "@/components/site/query-state";
import { LoadingPart, SKULLET_BLOCK } from "@/components/site/skullet";
import { ClassPicker } from "@/components/tf2/class-picker";
import {
	useWornWeapons,
	type WornWeapon,
} from "@/components/tf2/loadouts/use-worn-weapons";

import { isFiltering, matchingWeapon, type SlotFilter } from "./loadout-filter";
import { ownWeaponOf, positionOf, useOwnTf2Weapons } from "./own-tf2-weapons";
import {
	pickedIn,
	useSetWeapon,
	useWeaponLoadout,
	weaponImage,
} from "./use-weapon-loadout";
import { WeaponMerc } from "./weapon-merc";

/* The kept weapons bring the item picker: a chunk of its own, loaded for a
 * slot that has some. */
const WeaponShelf = dynamic(
	() => import("./weapon-picker").then((m) => m.WeaponShelf),
	{
		loading: () => <div className="h-40 rounded-lg" {...SKULLET_BLOCK} />,
		ssr: false,
	}
);

/** How long (ms) the mouse rests on a weapon before the player takes it, so
 * that crossing the list does not load every weapon in it. */
const PEEK_MS = 120;

const keptWords = (count: number): string => {
	if (count === 0) {
		return "No kept weapons";
	}
	return `${count} kept ${count === 1 ? "weapon" : "weapons"}`;
};

function WeaponPicture({
	copy,
	ownIcon,
}: {
	copy: WeaponCopy | null;
	ownIcon?: string;
}) {
	if (copy) {
		return (
			<ItemTile item={{ ...copy, image: weaponImage(copy) }} tooltip={false} />
		);
	}
	if (ownIcon) {
		return <Tf2ItemTile className="size-20" icon={ownIcon} />;
	}
	return (
		<span className="flex size-20 items-center justify-center rounded-[13px] border-2 border-border border-dashed">
			<SwordsIcon aria-hidden="true" className="size-6 text-muted-foreground" />
		</span>
	);
}

const TILE =
	"flex min-w-0 flex-col items-center gap-1 rounded-lg p-1.5 text-center";

/** One weapon slot; the chosen one is in the player's hands. */
function WeaponTile({
	copy,
	kept,
	label,
	on,
	onPick,
	own,
	worn,
}: {
	/** The kept weapon picked here, or null for the player's own. */
	copy: WeaponCopy | null;
	/** How many kept weapons fit this slot. */
	kept: number;
	label: string;
	on: boolean;
	onPick: () => void;
	own: ReturnType<typeof ownWeaponOf>;
	/** The weapon of the TF2 loadout in use, in place of the player's own. */
	worn: WornWeapon | undefined;
}) {
	const free = worn ?? own;
	const name = copy?.name ?? free?.name ?? "Your TF2 weapon";
	const fromLoadout = !copy && worn !== undefined;
	const body: ReactNode = (
		<>
			<WeaponPicture copy={copy} ownIcon={free?.icon} />
			<span className="text-[11px] text-muted-foreground uppercase tracking-wide">
				{label}
			</span>
			<span
				className={cn(
					"line-clamp-2 w-full text-xs leading-tight",
					copy ? "font-medium" : "text-muted-foreground"
				)}
			>
				{name}
			</span>
			{copy ? <QualityTag quality={copy.quality} /> : null}
			{fromLoadout ? (
				<span className="text-[11px] leading-tight">TF2 loadout</span>
			) : null}
			<WeaponWearLine
				className="w-full text-[11px] leading-tight"
				wear={copy?.wear}
			/>
			<span className="text-[11px] text-muted-foreground tabular-nums">
				{keptWords(kept)}
			</span>
		</>
	);
	const says = [
		`${label}: ${copy ? `${copy.quality} ${name}` : name}`,
		fromLoadout ? "from your TF2 loadout" : null,
		copy?.wear ? wearText(copy.wear) : null,
		keptWords(kept),
	];
	return (
		<button
			aria-label={says.filter(Boolean).join(", ")}
			aria-pressed={on}
			className={cn(
				TILE,
				"outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring",
				on ? "bg-brand/20 ring-2 ring-primary" : "hover:bg-muted"
			)}
			onClick={onPick}
			type="button"
		>
			{body}
		</button>
	);
}

/** The weapon the mouse or the keyboard rests on, a moment later. */
function usePeek() {
	const [peek, setPeek] = useState<WeaponCopy | null>(null);
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
	useEffect(() => () => clearTimeout(timer.current), []);
	return {
		look: (copy: WeaponCopy | null) => {
			clearTimeout(timer.current);
			timer.current = setTimeout(() => setPeek(copy), PEEK_MS);
		},
		peek,
		stop: () => {
			clearTimeout(timer.current);
			setPeek(null);
		},
	};
}

/** An empty slot says where a weapon for it comes from. */
function WhereToFind({
	className,
	slotName,
}: {
	className: string;
	slotName: string;
}) {
	const link = "font-medium text-foreground underline underline-offset-4";
	return (
		<p className="text-muted-foreground text-sm">
			No kept weapon for {className}'s {slotName} slot. Take one from a robot in{" "}
			<Link className={link} href="/servers">
				Mann vs. Machine
			</Link>{" "}
			or get one on the{" "}
			<Link className={link} href="/market?type=Weapon">
				market
			</Link>
			.
		</p>
	);
}

/** The player in 3D, and next to them their class, its three weapon slots
 * and the kept weapons of the chosen slot. */
function ClassWeapons({
	at,
	copies,
	onCls,
	pickedId,
	preset,
}: {
	/** The class and slot to open on; a slot the player picks wins. */
	at: { cls: WeaponClass; slot: number };
	copies: readonly WeaponCopy[];
	onCls: (cls: WeaponClassId) => void;
	/** The copy picked for a class slot of this preset. */
	pickedId: (classType: number, slot: number) => string | null;
	preset: number;
}) {
	const [chosenSlot, setSlot] = useState<number | null>(null);
	const { cls } = at;
	const slot = chosenSlot ?? at.slot;
	const { look, peek, stop } = usePeek();
	const own = useOwnTf2Weapons();
	const save = useSetWeapon();

	const worn = useWornWeapons(cls.id);
	const wornIn = (of: number) => worn[positionOf(cls.id, of)];
	const fitting = (of: number) =>
		copies.filter((c) => c.classType === cls.classType && c.slot === of);
	const pickedCopy = (of: number) => {
		const id = pickedId(cls.classType, of);
		return fitting(of).find((c) => c.inventoryId === id) ?? null;
	};
	const shelf = fitting(slot);
	const current = pickedCopy(slot);
	// A peek counts only for the class and slot it was made in.
	const inHands = shelf.find((c) => c === peek) ?? current;
	const kept = Object.fromEntries(
		LOADOUT_WEAPON_SLOTS.flatMap(({ slot: of }) => {
			const held = (of === slot ? inHands : pickedCopy(of)) ?? wornIn(of);
			return held ? [[of, held.defindex]] : [];
		})
	);

	return (
		<div className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
			<WeaponMerc
				className="h-64 md:sticky md:top-20 md:h-[28rem] md:self-start"
				cls={cls}
				holding={
					inHands?.name ??
					wornIn(slot)?.name ??
					ownWeaponOf(own.data, cls.id, slot)?.name ??
					"the stock weapon"
				}
				items={own.isPending ? undefined : (own.data?.[cls.id] ?? [])}
				kept={kept}
				slot={slot}
			/>
			<div className="min-w-0 space-y-3">
				<ClassPicker at={cls.id} className="sm:grid-cols-3" onPick={onCls} />
				<div className="grid grid-cols-3 gap-2">
					{LOADOUT_WEAPON_SLOTS.map(({ label, slot: of }) => (
						<WeaponTile
							copy={pickedCopy(of)}
							kept={fitting(of).length}
							key={of}
							label={label}
							on={of === slot}
							onPick={() => setSlot(of)}
							own={ownWeaponOf(own.data, cls.id, of)}
							worn={wornIn(of)}
						/>
					))}
				</div>
				{shelf.length > 0 ? (
					<WeaponShelf
						copies={shelf}
						current={current}
						key={`${cls.id}-${slot}`}
						onLook={look}
						onPick={(inventoryId) => {
							stop();
							save.mutate({
								classType: cls.classType,
								inventoryId,
								preset,
								slot,
							});
						}}
						slot={slot}
					/>
				) : (
					<WhereToFind
						className={cls.name}
						slotName={weaponSlotLabel(slot).toLowerCase()}
					/>
				)}
				{copies.length === 0 ? (
					<div className="space-y-1 text-sm">
						<p className="font-medium">You have no kept weapons yet.</p>
						<p className="text-muted-foreground">
							In MvM, a robot sometimes drops its weapon. Play the same class
							and press your pickup key (H by default) at the weapon to keep it.
							Then pick it here. Until then you use your own TF2 weapons.
						</p>
					</div>
				) : null}
			</div>
		</div>
	);
}

/** The class and slot the Weapons part opens on; null: no slot passes. */
function openAt(
	data: WeaponLoadoutData,
	own: Parameters<typeof ownWeaponOf>[0],
	{
		cls,
		filter,
		preset,
	}: { cls: WeaponClassId | ""; filter: SlotFilter; preset: number }
): { cls: WeaponClass; slot: number } | null {
	if (isFiltering(filter)) {
		return matchingWeapon(
			({ classType, id }, slot) => {
				const picked = pickedIn(data, { classType, preset, slot });
				const copy = data.copies.find((c) => c.inventoryId === picked);
				const free = ownWeaponOf(own, id, slot);
				return copy
					? { kept: true, name: copy.name, quality: copy.quality }
					: free && { kept: false, name: free.name };
			},
			filter,
			cls
		);
	}
	return {
		cls:
			WEAPON_CLASSES.find((c) => c.id === cls) ??
			// Opens on a class that has something to pick.
			WEAPON_CLASSES.find((c) =>
				data.copies.some((copy) => copy.classType === c.classType)
			) ??
			WEAPON_CLASSES[0],
		slot: 0,
	};
}

/** The Weapons part of a preset, or `none` when the filter leaves no slot. */
export function WeaponLoadout({
	cls,
	filter,
	none = null,
	onCls,
	preset,
}: {
	/** The class to show, "" for one that has kept weapons. */
	cls: WeaponClassId | "";
	filter: SlotFilter;
	none?: ReactNode;
	onCls: (cls: WeaponClassId) => void;
	preset: number;
}) {
	const { data, error, isPending, refetch } = useWeaponLoadout();
	const own = useOwnTf2Weapons();
	const at = data ? openAt(data, own.data, { cls, filter, preset }) : null;
	if (data && !at) {
		return none ? <div className="md:col-span-2">{none}</div> : null;
	}
	return (
		<section
			aria-labelledby="loadout-weapons"
			className="space-y-3 rounded-lg bg-tint p-3 md:col-span-2"
		>
			<h3
				className="font-medium text-muted-foreground text-xs uppercase tracking-wide"
				id="loadout-weapons"
			>
				Weapons
			</h3>
			{isPending ? (
				<LoadingPart label="Loading weapons" loading>
					<div
						className="h-[32rem] rounded-lg md:h-[28rem]"
						{...SKULLET_BLOCK}
					/>
				</LoadingPart>
			) : null}
			{error && !data ? (
				<QueryError
					error={error}
					onRetry={() => refetch()}
					title="Couldn't load your weapons"
				/>
			) : null}
			{data && at ? (
				<ClassWeapons
					at={at}
					copies={data.copies}
					onCls={onCls}
					pickedId={(classType, slot) =>
						pickedIn(data, { classType, preset, slot })
					}
					preset={preset}
				/>
			) : null}
		</section>
	);
}
