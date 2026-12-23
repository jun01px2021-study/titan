"use client";

import {
	type EquippedPosition,
	type PlayerEquipped,
	playerEquippedSchema,
	TF2_STEAM_API_PATH,
} from "@hype/contracts/tf2-steam";
import type { WeaponClass } from "@hype/contracts/weapon-loadout";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export const OWN_WEAPONS_KEY = ["tf2-steam", "me", "equipped"] as const;

/**
 * What the player has equipped in TF2 itself (Steam), for the slots without a
 * kept weapon. Null when it cannot be shown: a private backpack, or Steam
 * away.
 */
export const useOwnTf2Weapons = () =>
	useQuery({
		queryFn: async () => {
			const body = await api.get<unknown>(`${TF2_STEAM_API_PATH}/me/equipped`);
			const read = playerEquippedSchema.safeParse(body);
			return read.success && !read.data.private ? read.data.classes : null;
		},
		queryKey: OWN_WEAPONS_KEY,
		retry: false,
		staleTime: 5 * 60_000,
	});

/**
 * Steam's name for each weapon slot: the Spy's revolver is a "secondary"
 * there and his sapper a "building".
 */
const POSITIONS: readonly EquippedPosition[] = [
	"primary",
	"secondary",
	"melee",
];
const SPY_POSITIONS: readonly EquippedPosition[] = [
	"secondary",
	"building",
	"melee",
];

/** Steam's loadout position of a class's weapon slot (0 to 2). */
export const positionOf = (
	cls: WeaponClass["id"],
	slot: number
): EquippedPosition =>
	(cls === "spy" ? SPY_POSITIONS : POSITIONS)[slot] ?? "melee";

/** The player's own weapon in a slot, or null when it is not known. */
export function ownWeaponOf(
	classes: PlayerEquipped["classes"] | null | undefined,
	cls: WeaponClass["id"],
	slot: number
): { icon?: string; name: string } | null {
	const position = positionOf(cls, slot);
	return classes?.[cls].find((item) => item.position === position) ?? null;
}
