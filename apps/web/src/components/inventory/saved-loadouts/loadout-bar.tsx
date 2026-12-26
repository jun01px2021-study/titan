"use client";

// Above the slots of a class (#2031): the loadout it wears by name, and Save,
// Share, My loadouts and Browse, all on this page.

import type { PresetLoadout } from "@hype/contracts/tf2-creations/active";
import type { Visibility } from "@hype/contracts/tf2-creations/index";
import { wearsAnything } from "@hype/contracts/tf2-creations/random";
import {
	LOADOUT_WEAPON_SLOTS,
	type WeaponClass,
	type WeaponLoadout,
} from "@hype/contracts/weapon-loadout";
import { Button } from "@hype/ui/components/button";
import { BookmarkIcon, GlobeIcon, SaveIcon, Share2Icon } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";

import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { openHref } from "@/components/tf2/loadouts/loadout-payload";
import { giveLink } from "@/components/tf2/loadouts/share-link";
import { useMe } from "@/hooks/use-me";

import { keptIn } from "../class-wear";
import { positionOf } from "../own-tf2-weapons";
import { useSheetView } from "./use-sheet-view";
import { useWear } from "./use-wear";
import { isWorn, WearButton } from "./wear-button";
import { wearChange } from "./wear-change";
import type { WornDialogKind } from "./worn-dialog";

/* Chunks of their own, loaded when first opened. */
const LoadoutSheet = dynamic(
	() => import("./loadout-sheet").then((m) => m.LoadoutSheet),
	{ ssr: false }
);
const WornDialog = dynamic(
	() => import("./worn-dialog").then((m) => m.WornDialog),
	{ ssr: false }
);

const SEEN_BY: Readonly<Record<Visibility, string>> = {
	private: "only you can open it",
	public: "everyone finds it in Browse",
	unlisted: "anyone with the link can open it",
};

/** The loadout by name, and whether the class still wears it as saved. */
function Standing({ worn }: { worn: PresetLoadout | null }) {
	if (!worn) {
		return "Pick items or wear a saved loadout. Empty slots are your own Steam items.";
	}
	const { saved } = worn;
	if (!saved) {
		return "Not in My loadouts yet.";
	}
	return (
		<>
			<b className="font-semibold text-foreground">{saved.name}</b>
			{saved.changed
				? ", changed since you saved it."
				: `, ${SEEN_BY[saved.visibility]}.`}
		</>
	);
}

const AND = new Intl.ListFormat("en");

/** Weapons of the Titan inventory belong to the player, not to a loadout. */
export function keptNote(
	kept: WeaponLoadout,
	cls: WeaponClass,
	preset: number
): string | null {
	const names = LOADOUT_WEAPON_SLOTS.flatMap(
		({ slot }) =>
			keptIn(kept, cls, preset, positionOf(cls.id, slot)).inUse?.name ?? []
	);
	if (names.length === 0) {
		return null;
	}
	return names.length === 1
		? `${names[0]} is from your Titan inventory. It is not part of a saved or shared loadout.`
		: `${AND.format(names)} are from your Titan inventory. They are not part of a saved or shared loadout.`;
}

export function LoadoutBar({
	cls,
	kept,
	preset,
	worn: row,
}: {
	cls: WeaponClass;
	kept: WeaponLoadout;
	preset: number;
	/** What the class wears in the preset. */
	worn: PresetLoadout | undefined;
}) {
	const { data: me } = useMe();
	const [view, setView] = useSheetView();
	const sheetMounted = useOpenedOnce(view !== null);
	const [dialog, setDialog] = useState<WornDialogKind | null>(null);
	// The window keeps its text while it closes.
	const [last, setLast] = useState<WornDialogKind>("save");
	const dialogMounted = useOpenedOnce(dialog !== null);
	const wear = useWear(preset);
	const worn = row && wearsAnything(row.payload) ? row : null;
	const note = keptNote(kept, cls, preset);

	const ask = (kind: WornDialogKind) => {
		setLast(kind);
		setDialog(kind);
	};
	const share = () => {
		const saved = worn?.saved;
		if (saved && !saved.changed && saved.visibility !== "private") {
			giveLink({ path: openHref(saved.slug), title: saved.name });
		} else {
			ask("share");
		}
	};

	return (
		<div className="space-y-2">
			<p className="text-pretty text-muted-foreground text-sm">
				<Standing worn={worn} />
			</p>
			<div className="flex flex-wrap gap-2">
				<Button disabled={!worn} onClick={() => ask("save")} size="sm">
					<SaveIcon aria-hidden />
					Save
				</Button>
				<Button disabled={!worn} onClick={share} size="sm" variant="secondary">
					<Share2Icon aria-hidden />
					Share
				</Button>
				<Button
					aria-haspopup="dialog"
					onClick={() => setView("mine")}
					size="sm"
					variant="secondary"
				>
					<BookmarkIcon aria-hidden />
					My loadouts
				</Button>
				<Button
					aria-haspopup="dialog"
					onClick={() => setView("browse")}
					size="sm"
					variant="secondary"
				>
					<GlobeIcon aria-hidden />
					Browse
				</Button>
			</div>
			{note ? (
				<p className="text-pretty text-muted-foreground text-sm">{note}</p>
			) : null}
			{sheetMounted ? (
				<LoadoutSheet
					cls={cls}
					onView={setView}
					view={view}
					wearFor={(one) => {
						const mine = one.owner.id === me?.user.id;
						return (
							<WearButton
								name={one.name}
								on={isWorn(worn, one, mine)}
								onWear={() =>
									wear([wearChange({ cls, kept, mine, preset, row: one })])
								}
							/>
						);
					}}
				/>
			) : null}
			{dialogMounted && worn ? (
				<WornDialog
					cls={cls}
					kind={last}
					onClose={() => setDialog(null)}
					open={dialog !== null}
					preset={preset}
					worn={worn}
				/>
			) : null}
		</div>
	);
}
