"use client";

// What the signed-in player's Strange loadout weapons counted so far (#1911),
// for their own loadout page. Asked for only while one is worn.

import { useQuery } from "@tanstack/react-query";

import { weaponCounts } from "@/lib/tf2/loadouts";

import type { Kit } from "../loadout-kit";

export const useWeaponCounts = (kit: Kit) =>
	useQuery({
		enabled: Object.values(kit).some(({ quality }) => quality === "strange"),
		queryFn: weaponCounts,
		queryKey: ["tf2", "weapon-counts"],
		staleTime: 30_000,
	}).data;
