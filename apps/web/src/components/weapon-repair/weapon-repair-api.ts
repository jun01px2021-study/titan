"use client";

// The calls of the Weapon Repair Kit (#1658): the worn weapons it works on, and
// using it on one of them.
import type { InventoryPage, InventoryRow } from "@hype/contracts/inventory";
import type { WeaponRepair } from "@hype/contracts/weapon-kits";
import type { WeaponWear } from "@hype/contracts/weapon-wear";
import { useQuery } from "@tanstack/react-query";

import { INVENTORY_KEY } from "@/components/inventory/hooks";
import { api } from "@/lib/api-client";

/** A custom weapon a kit can do something for. */
export type WornWeapon = InventoryRow & { wear: WeaponWear };

/** Worn, and neither broken nor full. A present does not say what is inside. */
export function isWornWeapon(row: InventoryRow): row is WornWeapon {
	const { wear, wrap } = row;
	return Boolean(!wrap && wear && wear.left > 0 && wear.left < wear.max);
}

export const useWornWeapons = (search: string) =>
	useQuery({
		queryFn: () =>
			api.get<InventoryPage>("/api/inventory/users/me/items", {
				category: "Weapon",
				limit: 500,
				mode: "inspect",
				...(search ? { search } : {}),
			}),
		queryKey: [...INVENTORY_KEY, "worn-weapons", search],
		select: (page) => page.items.filter(isWornWeapon),
	});

export interface RepairAnswer {
	item: InventoryRow;
	message: string;
	repair: WeaponRepair;
}

/** Use the kit `toolId` up on the weapon `itemId`. */
export const repairWeapon = (
	{ itemId, toolId }: { itemId: string; toolId: string },
	idempotencyKey: string
) =>
	api.post<RepairAnswer>(
		`/api/inventory/items/${encodeURIComponent(itemId)}/repair`,
		{ toolId },
		{ idempotencyKey }
	);
