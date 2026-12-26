"use client";

// Shares a whole preset (#2031): what every class wears in it, in one link.
// The link shows a copy, so picks that change later do not change it. A
// preset that was shared as it is now gets the same link again.

import type { PresetLoadout } from "@hype/contracts/tf2-creations/active";
import type { SharedPreset } from "@hype/contracts/tf2-creations/index";
import { wearsAnything } from "@hype/contracts/tf2-creations/random";
import {
	LOADOUT_WEAPON_SLOTS,
	WEAPON_CLASSES,
	type WeaponLoadout,
} from "@hype/contracts/weapon-loadout";
import { Button } from "@hype/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { Share2Icon } from "lucide-react";
import { useState } from "react";

import { ConfirmDialog } from "@/components/core/confirm-button";
import { loadoutErrorText } from "@/components/tf2/loadouts/loadout-errors";
import { PRESET_LOADOUTS_KEY } from "@/components/tf2/loadouts/loadout-keys";
import {
	type LoadoutPayload,
	presetHref,
} from "@/components/tf2/loadouts/loadout-payload";
import { giveLink } from "@/components/tf2/loadouts/share-link";
import { usePresetLoadouts } from "@/components/tf2/loadouts/use-preset-loadouts";
import { saveTurn } from "@/lib/instant-save";
import { presetLoadouts } from "@/lib/tf2/loadouts";
import { createSharedPreset, mySharedPresets } from "@/lib/tf2/presets";
import { toast } from "@/lib/toast";

import { presetTitle } from "../equip-words";
import { usePresetName } from "../use-loadout";
import { pickedIn } from "../use-weapon-loadout";
import { samePreset } from "./same-preset";

const dressed = (rows: readonly PresetLoadout[]): PresetLoadout[] =>
	rows.filter(({ payload }) => wearsAnything(payload));

/** A link could not open these items yet: they are the player's alone. */
const isPrivate = ({ saved }: PresetLoadout): boolean =>
	!saved || saved.changed || saved.visibility === "private";

/** The link of this very preset, when it was shared before. */
async function sharedBefore(
	name: string,
	loadouts: readonly LoadoutPayload[],
	cursor?: string
): Promise<SharedPreset["Summary"] | null> {
	const page = await mySharedPresets(cursor);
	const found = page.items.find(
		(row) =>
			row.name === name &&
			row.visibility !== "private" &&
			samePreset(row.payload.loadouts, loadouts)
	);
	if (found || !page.nextCursor) {
		return found ?? null;
	}
	return sharedBefore(name, loadouts, page.nextCursor);
}

interface ShareRequest {
	/** The player said yes to a link that anyone can open. */
	agreed: boolean;
	/** What the link is called: "Preset A", or the player's own name for it. */
	name: string;
	preset: number;
}

/** The shared copy, or null when the player has to be asked first. */
async function sharePreset({
	agreed,
	name,
	preset,
}: ShareRequest): Promise<{ name: string; slug: string } | null> {
	const rows = dressed((await presetLoadouts(preset)).loadouts);
	const loadouts = rows.map(({ payload }) => payload);
	const before = await sharedBefore(name, loadouts);
	if (before) {
		return before;
	}
	if (!agreed && rows.some(isPrivate)) {
		return null;
	}
	return createSharedPreset({
		name,
		payload: { loadouts, schemaVersion: 1 },
		visibility: "unlisted",
	});
}

/** A weapon of the Titan inventory is in use somewhere in the preset. */
const hasTitanWeapon = (kept: WeaponLoadout, preset: number): boolean =>
	WEAPON_CLASSES.some(({ classType }) =>
		LOADOUT_WEAPON_SLOTS.some(
			({ slot }) => pickedIn(kept, { classType, preset, slot }) !== null
		)
	);

export function SharePreset({
	kept,
	preset,
}: {
	kept: WeaponLoadout;
	preset: number;
}) {
	const { data } = usePresetLoadouts(preset);
	const [asking, setAsking] = useState(false);
	const share = useMutation({
		mutationFn: sharePreset,
		onError: (error) => toast.error(loadoutErrorText(error)),
		onSuccess: (made) => {
			if (made) {
				giveLink({ path: presetHref(made.slug), title: made.name });
			} else {
				setAsking(true);
			}
		},
		// After the picks that are on their way.
		scope: saveTurn(PRESET_LOADOUTS_KEY),
	});
	const name = presetTitle(usePresetName()(preset));
	const titan = hasTitanWeapon(kept, preset)
		? " Weapons from your Titan inventory are not part of it."
		: "";
	return (
		<>
			<Button
				busy={share.isPending}
				disabled={!data || dressed(data.loadouts).length === 0}
				onClick={() => share.mutate({ agreed: false, name, preset })}
				size="sm"
				variant="secondary"
			>
				<Share2Icon aria-hidden />
				Share preset
			</Button>
			<ConfirmDialog
				confirmLabel="Share"
				description={`Anyone with the link can see the TF2 items of every class in it.${titan} What you change later does not change the link.`}
				onConfirm={() => share.mutate({ agreed: true, name, preset })}
				onOpenChange={setAsking}
				open={asking}
				title={`Share ${name}?`}
			/>
		</>
	);
}
