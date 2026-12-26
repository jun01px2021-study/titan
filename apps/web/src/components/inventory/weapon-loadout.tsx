"use client";

// What the player wears in a loadout preset, per class (#1349, #1726): weapons,
// hats and eight taunts (#2014), any TF2 item for free and the Titan taunts
// they own. A weapon kept in MvM goes first in game. An empty weapon or hat
// slot is the player's own Steam item. The player stands next to the slots in
// 3D with the chosen weapon (#1642) and their Backbling (#332).

import { plainText } from "@hype/contracts/colour-codes";
import type { WeaponCounts } from "@hype/contracts/tf2-creations/active";
import type { PresetLoadouts } from "@hype/contracts/tf2-creations/index";
import type { EquippedItem, EquippedPosition } from "@hype/contracts/tf2-steam";
import {
	LOADOUT_WEAPON_SLOTS,
	WEAPON_CLASSES,
	type WeaponClass,
	type WeaponClassId,
	type WeaponCopy,
	type WeaponLoadout as WeaponLoadoutData,
} from "@hype/contracts/weapon-loadout";
import type { ClassCatalog } from "@hype/tf-stage";
import dynamic from "next/dynamic";
import { type ReactNode, useState } from "react";

import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { QueryError } from "@/components/site/query-state";
import { LoadingPart, SKULLET_BLOCK } from "@/components/site/skullet";
import { ClassPicker } from "@/components/tf2/class-picker";
import { kitEntry } from "@/components/tf2/gold-items";
import { wornName } from "@/components/tf2/item-quality";
import {
	COSMETIC_SLOTS,
	hasTaunt,
	isWeaponSlot,
	type Kit,
	type KitItem,
	moveTaunt,
	type SlotId,
	settledSlot,
	slotAt,
	slotKind,
	slotsFor,
} from "@/components/tf2/loadout-kit";
import { LoadoutSlots, type SlotStandIn } from "@/components/tf2/loadout-slots";
import { usePresetLoadouts } from "@/components/tf2/loadouts/use-preset-loadouts";
import { useWeaponCounts } from "@/components/tf2/loadouts/use-weapon-counts";
import { rankedName, strangeLook } from "@/components/tf2/strange-pick";
import { isTauntSlot } from "@/components/tf2/taunt-slots";
import { useKitCatalog } from "@/components/tf2/use-kit-catalog";
import { useLoadoutTeam } from "@/components/tf2/use-loadout-team";
import { TeamToggle } from "@/components/tf2-scene/screen/team-toggle";
import { backblingWorn } from "@/lib/backbling-worn";

import { classWears, filledClasses, keptIn, wornBy } from "./class-wear";
import { wornWhen } from "./equip-words";
import {
	type ClassSlot,
	isFiltering,
	matchingClassSlot,
	type SlotFilter,
} from "./loadout-filter";
import { keptStandIn, ownStandIn } from "./loadout-stand-ins";
import { positionOf, useOwnTf2Weapons } from "./own-tf2-weapons";
import { PlayingClass } from "./playing-class";
import { LoadoutBar } from "./saved-loadouts/loadout-bar";
import { othersIn } from "./spread/spread-item";
import type { LoadoutSlotView } from "./types";
import { useClassKit } from "./use-class-kit";
import { usePresetName } from "./use-loadout";
import { useWeaponLoadout } from "./use-weapon-loadout";
import { WeaponMerc } from "./weapon-merc";
import { ownCosmetics } from "./weapon-merc-spec";

/* The picker brings TF2's whole item list: a chunk of its own, loaded when a
 * slot is first pressed. */
const Tf2SlotPicker = dynamic(
	() => import("./tf2-slot-picker").then((m) => m.Tf2SlotPicker),
	{ ssr: false }
);

/* Randomize, Film it, Fetch my loadout and the shared preset come after the
 * slots: chunks of their own. Until then their place is kept. */
const LoadoutTools = dynamic(
	() => import("./saved-loadouts/loadout-tools").then((m) => m.LoadoutTools),
	{ loading: () => <div className="h-[4.5rem] sm:h-8" />, ssr: false }
);
const SharePreset = dynamic(
	() => import("./saved-loadouts/share-preset").then((m) => m.SharePreset),
	{ ssr: false }
);

type OwnItems = ReturnType<typeof useOwnTf2Weapons>["data"];

/** What the slots show that is not a TF2 pick: the kept weapons in use, and
 * the player's own Steam items in the slots left empty. */
function standInsOf({
	catalog,
	inUse,
	items,
	kit,
}: {
	catalog: ClassCatalog | null;
	inUse: (slot: SlotId) => WeaponCopy | null;
	items: readonly EquippedItem[];
	kit: Kit;
}): Partial<Record<SlotId, SlotStandIn>> {
	const shown: Partial<Record<SlotId, SlotStandIn>> = {};
	for (const slot of ["primary", "secondary", "melee", "pda2"] as const) {
		const copy = inUse(slot);
		const own = items.find((item) => item.position === slot);
		if (copy) {
			shown[slot] = keptStandIn(copy);
		} else if (own && !kit[slot]) {
			shown[slot] = ownStandIn(own, catalog);
		}
	}
	const empty = COSMETIC_SLOTS.filter((slot) => !kit[slot]);
	for (const [n, item] of ownCosmetics(catalog, items, kit).entries()) {
		const slot = empty[n];
		if (slot) {
			shown[slot] = ownStandIn(item, catalog);
		}
	}
	return shown;
}

/** The name of the weapon in the player's hands. */
function handsOf({
	catalog,
	copy,
	counts,
	own,
	pick,
	slot,
}: {
	catalog: ClassCatalog | null;
	copy: WeaponCopy | null;
	counts: WeaponCounts | undefined;
	own: EquippedItem | undefined;
	pick: KitItem | undefined;
	slot: SlotId;
}): string {
	if (copy) {
		return copy.name;
	}
	const picked = pick && catalog ? kitEntry(catalog, pick) : undefined;
	return pick && picked
		? rankedName(wornName(pick, picked.n), strangeLook(slot, pick, counts))
		: (own?.name ?? "the stock weapon");
}

/** The models of the kept weapons in use, by weapon slot. */
const keptModelsOf = (
	cls: WeaponClassId,
	inUse: (of: EquippedPosition) => WeaponCopy | null
) =>
	Object.fromEntries(
		LOADOUT_WEAPON_SLOTS.flatMap(({ slot: place }) => {
			const copy = inUse(positionOf(cls, place));
			return copy ? [[place, copy.defindex]] : [];
		})
	);

/** A slot pressed on this page, for the class it was pressed on. */
interface Pressed {
	cls: WeaponClassId;
	slot: SlotId;
}

/** The slot pressed on this class, if one was. */
const pressedOn = (cls: WeaponClassId, pressed: Pressed | null) =>
	pressed?.cls === cls ? pressed.slot : null;

/** The slots once the preset's items are in; what went wrong when they can't
 * be. */
function WhenLoaded({
	children,
	worn,
}: {
	children: ReactNode;
	worn: ReturnType<typeof usePresetLoadouts>;
}) {
	if (worn.data) {
		return children;
	}
	return worn.error ? (
		<QueryError
			error={worn.error}
			onRetry={() => worn.refetch()}
			title="Couldn't load your items"
		/>
	) : (
		<LoadingPart label="Loading your items" loading>
			<div className="h-[28rem] rounded-lg" {...SKULLET_BLOCK} />
		</LoadingPart>
	);
}

/** The player in 3D, and next to them their class and its slots. */
function ClassItems({
	activePreset,
	at,
	backbling,
	classRow,
	data,
	onCls,
	preset,
}: {
	activePreset: number;
	/** The class to show, and the slot the filter found. */
	at: { cls: WeaponClass; slot: SlotId | null };
	backbling: LoadoutSlotView["item"];
	classRow: boolean;
	data: WeaponLoadoutData;
	onCls: (cls: WeaponClassId) => void;
	preset: number;
}) {
	const { cls } = at;
	const [inHand, setInHand] = useState<Pressed | null>(null);
	// The slot stays while the picker closes, so its text does not change.
	const [opened, setOpened] = useState<Pressed | null>(null);
	const [open, setOpen] = useState(false);
	const own = useOwnTf2Weapons();
	const classKit = useClassKit(cls, preset, data);
	const { kit, put, save, worn } = classKit;
	const counts = useWeaponCounts(kit);
	const [team, setTeam] = useLoadoutTeam();

	const slot = pressedOn(cls.id, opened) ?? "primary";
	const pickerMounted = useOpenedOnce(open);
	const { catalog, state, taunts } = useKitCatalog(
		cls.id,
		open || Object.keys(kit).length > 0,
		hasTaunt(kit) || (open && isTauntSlot(slot))
	);

	const slots = slotsFor(cls.id, kit, true);
	const inUse = (of: EquippedPosition | SlotId) =>
		keptIn(data, cls, preset, of).inUse;
	const found = at.slot && isWeaponSlot(at.slot) ? at.slot : null;
	const held = slotAt(
		slots,
		pressedOn(cls.id, inHand) ?? found ?? classKit.held
	);
	const items = own.data?.[cls.id] ?? [];
	const here = keptIn(data, cls, preset, slot);
	const row = worn.data?.loadouts.find((one) => one.class === cls.id);
	const note = wornWhen(
		worn.data?.enabled ?? true,
		preset === activePreset,
		usePresetName()(preset)
	);

	const show = (of: SlotId) => {
		if (isWeaponSlot(of)) {
			setInHand({ cls: cls.id, slot: of });
		}
		setOpened({ cls: cls.id, slot: settledSlot(kit, of) });
		setOpen(true);
	};

	return (
		<div className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
			<div className="space-y-2 md:sticky md:top-20 md:self-start">
				<WeaponMerc
					back={backblingWorn(
						backbling?.function,
						cls.id,
						backbling?.paint?.spec
					)}
					backName={backbling ? plainText(backbling.name) : undefined}
					body={inUse(held)?.body}
					className="h-64 md:h-[28rem]"
					cls={cls}
					holding={handsOf({
						catalog,
						copy: inUse(held),
						counts,
						own: items.find((item) => item.position === held),
						pick: kit[held],
						slot: held,
					})}
					items={own.isPending || worn.isPending ? undefined : items}
					kept={keptModelsOf(cls.id, inUse)}
					kit={kit}
					slot={keptIn(data, cls, preset, held).place ?? 0}
					team={team}
				/>
				<TeamToggle className="justify-center" onChange={setTeam} team={team} />
			</div>
			<div className="min-w-0 space-y-3">
				{classRow ? (
					<ClassPicker
						at={cls.id}
						filled={filledClasses(data, worn.data, preset)}
						onPick={onCls}
					/>
				) : null}
				<PlayingClass at={cls.id} onPick={onCls} />
				<WhenLoaded worn={worn}>
					<LoadoutBar cls={cls} kept={data} preset={preset} worn={row} />
					<LoadoutSlots
						alsoOn={othersIn(classWears(data, worn.data, preset), cls.id)}
						at={open ? slot : at.slot}
						catalog={catalog}
						counts={counts}
						held={held}
						kit={kit}
						narrow
						onOpen={show}
						slots={slots}
						standIns={standInsOf({ catalog, inUse, items, kit })}
						team={team}
					/>
					<LoadoutTools
						cls={cls}
						key={`${preset}-${cls.id}`}
						loadout={{
							cls: cls.id,
							effect: "",
							held: classKit.held,
							kit,
							name: row?.saved?.name ?? "",
							team,
						}}
						preset={preset}
					/>
					<p className="text-pretty text-muted-foreground text-sm">{note}</p>
				</WhenLoaded>
				{pickerMounted ? (
					<Tf2SlotPicker
						catalog={catalog}
						cls={cls}
						counts={counts}
						keptCount={here.copies.length}
						keptInUse={here.inUse}
						kit={kit}
						listState={isTauntSlot(slot) && state === "ready" ? taunts : state}
						note={note}
						onClose={() => setOpen(false)}
						onMove={(list, from, to) => {
							save(list, moveTaunt(kit, from, to));
							setOpened({ cls: cls.id, slot: to });
						}}
						onPick={(list, pick) => {
							const next = put(list, slot, pick);
							setOpened({ cls: cls.id, slot: settledSlot(next, slot) });
						}}
						open={open}
						preset={preset}
						slot={slot}
					/>
				) : null}
			</div>
		</div>
	);
}

/** What a slot is found by besides its name. */
const KIND_WORDS = {
	cosmetic: "Hat",
	taunt: "",
	weapon: "Weapon",
} as const;

/** The slots of a class as the search and the filter see them. */
function searchableSlots(
	kept: WeaponLoadoutData,
	worn: PresetLoadouts | undefined,
	own: OwnItems,
	preset: number
) {
	return (cls: WeaponClass): ClassSlot<SlotId>[] => {
		const { kit } = wornBy(worn, cls.id);
		return slotsFor(cls.id, kit, true).map(({ id, name }) => {
			const copy = keptIn(kept, cls, preset, id).inUse;
			const mine = kit[id]
				? undefined
				: own?.[cls.id].find((item) => item.position === id);
			return {
				filled: Boolean(copy ?? kit[id]),
				id,
				name: copy?.name ?? mine?.name,
				quality: copy?.quality,
				words: `${name} ${KIND_WORDS[slotKind(id)]}`,
			};
		});
	};
}

/** Opens on a class that wears something here, else on one that has a kept
 * weapon to pick. */
const firstClass = (
	kept: WeaponLoadoutData,
	worn: PresetLoadouts | undefined
): WeaponClass =>
	WEAPON_CLASSES.find((cls) =>
		worn?.loadouts.some(
			(row) => row.class === cls.id && row.payload.items.length > 0
		)
	) ??
	WEAPON_CLASSES.find((cls) =>
		kept.copies.some((copy) => copy.classType === cls.classType)
	) ??
	WEAPON_CLASSES[0];

/** The TF2 items of a preset, or `none` when the filter leaves no slot. */
export function WeaponLoadout({
	activePreset,
	backbling,
	classRow = true,
	cls,
	filter,
	none = null,
	onCls,
	preset,
}: {
	/** The preset used in game. */
	activePreset: number;
	/** The Backbling this preset wears, on every class. */
	backbling: LoadoutSlotView["item"];
	/** False when the page has a row of classes for it already. */
	classRow?: boolean;
	/** The class to show, "" for one that has something. */
	cls: WeaponClassId | "";
	filter: SlotFilter;
	none?: ReactNode;
	onCls: (cls: WeaponClassId) => void;
	preset: number;
}) {
	const { data, error, isPending, refetch } = useWeaponLoadout();
	const worn = usePresetLoadouts(preset);
	const own = useOwnTf2Weapons();
	// Without a class of the player's choice, the preset says which one.
	const waits = isPending || (cls === "" && worn.isPending);

	let at: { cls: WeaponClass; slot: SlotId | null } | null = null;
	if (data && !waits) {
		at = isFiltering(filter)
			? matchingClassSlot(
					searchableSlots(data, worn.data, own.data, preset),
					filter,
					cls
				)
			: {
					cls:
						WEAPON_CLASSES.find(({ id }) => id === cls) ??
						firstClass(data, worn.data),
					slot: null,
				};
		if (!at) {
			return none ? <div className="md:col-span-2">{none}</div> : null;
		}
	}
	return (
		<section
			aria-labelledby="loadout-weapons"
			className="space-y-3 rounded-lg bg-tint p-3 md:col-span-2"
		>
			<div className="flex min-h-8 items-center justify-between gap-2">
				<h3
					className="font-medium text-muted-foreground text-xs uppercase tracking-wide"
					id="loadout-weapons"
				>
					Weapons, hats and taunts
				</h3>
				{data ? <SharePreset kept={data} key={preset} preset={preset} /> : null}
			</div>
			{waits ? (
				<LoadingPart label="Loading your items" loading>
					<div
						className="h-[48rem] rounded-lg md:h-[36rem]"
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
				<ClassItems
					activePreset={activePreset}
					at={at}
					backbling={backbling}
					classRow={classRow}
					data={data}
					onCls={onCls}
					preset={preset}
				/>
			) : null}
		</section>
	);
}
