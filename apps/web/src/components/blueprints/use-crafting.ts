"use client";

// The calls of the Blueprints pages (#1658): what the player can craft with,
// the craft itself, and taking the heart or the loadout off an item.
import { type FreeableLock, freed } from "@hype/contracts/blueprint-rules";
import {
	CRAFT_FEE_CHANGED,
	type CraftingState,
	type CraftRequest,
	type CraftResponse,
	type OwnedItem,
} from "@hype/contracts/blueprints";
import type { LoadoutPresetsResponse } from "@hype/contracts/loadout-presets";
import type { WeaponLoadout } from "@hype/contracts/weapon-loadout";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import {
	INVENTORY_KEY,
	toastError,
	useInvalidateInventory,
} from "@/components/inventory/hooks";
import { ApiError, api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { instantView, useInstantSave } from "@/lib/instant-save";
import { toast } from "@/lib/toast";

import { FREE_TEXT } from "./labels";

/** Under the inventory key: every inventory change refreshes the page too. */
export const CRAFTING_KEY = [...INVENTORY_KEY, "blueprints"] as const;

export const useCrafting = (signedIn: boolean) =>
	useQuery({
		enabled: signedIn,
		queryFn: () => api.get<CraftingState>("/api/blueprints/me"),
		queryKey: CRAFTING_KEY,
	});

/**
 * One craft. A retry of the same picks after a network error sends the same
 * key, so the server answers with the first craft instead of making another.
 * A refused craft loads the inventory again: the sheet then marks what is gone.
 */
export function useCraft(onDone: (result: CraftResponse) => void) {
	const invalidate = useInvalidateInventory();
	const attempt = useAttemptKey();
	const router = useRouter();
	return useMutation({
		mutationFn: (request: CraftRequest) => {
			const { blueprintId, ...body } = request;
			return api.post<CraftResponse>(
				`/api/blueprints/${encodeURIComponent(blueprintId)}/craft`,
				body,
				{ idempotencyKey: attempt.keyFor(request) }
			);
		},
		onError: (error) => {
			attempt.settle(error);
			toastError(error);
			invalidate();
			if (error instanceof ApiError && error.code === CRAFT_FEE_CHANGED) {
				// The recipe itself, with its average, comes with the page.
				router.refresh();
			}
		},
		onSuccess: (result) => {
			attempt.reset();
			onDone(result);
			invalidate();
		},
	});
}

interface Freeing {
	item: OwnedItem;
	lock: FreeableLock;
}

/** Take a weapon out of every class and preset that uses it. */
async function unequipWeapon(inventoryId: string): Promise<void> {
	const { presets } = await api.get<WeaponLoadout>(
		"/api/inventory/loadout/weapons"
	);
	for (const { picks, preset } of presets) {
		for (const pick of picks) {
			if (pick.inventoryId === inventoryId) {
				// biome-ignore lint/performance/noAwaitInLoops: one slot after the other, a copy is in a few at most
				await api.put(
					`/api/inventory/loadout/${preset}/weapons/${pick.classType}/${pick.slot}`,
					{ inventoryId: null }
				);
			}
		}
	}
}

/** Take any other item off, in every preset and class (#2024). */
async function unequipItem(itemId: string): Promise<void> {
	const { layers } = await api.get<LoadoutPresetsResponse>(
		"/api/inventory/loadout/presets"
	);
	for (const [layer, slots] of Object.entries(layers)) {
		for (const { item, slot } of slots) {
			if (item?.itemId === itemId) {
				// biome-ignore lint/performance/noAwaitInLoops: one slot after the other, they change the same loadout
				await api.delete(`/api/inventory/loadout/${layer}/${slot}`);
			}
		}
	}
}

const unequip = ({ id, itemId, single }: OwnedItem): Promise<void> =>
	single ? unequipWeapon(id) : unequipItem(itemId);

const free = ({ item, lock }: Freeing): Promise<unknown> =>
	lock === "favourite"
		? api.post(
				`/api/inventory/items/${encodeURIComponent(item.id)}/favourite`,
				{
					favourite: false,
				}
			)
		: unequip(item);

const FREE_VIEWS = [
	instantView<CraftingState, Freeing>({
		queryKey: CRAFTING_KEY,
		show: (state, { item, lock }) => ({
			...state,
			inventory: state.inventory.map((row) =>
				row.id === item.id ? freed(row, lock) : row
			),
		}),
	}),
];

/** Takes the heart or the loadout off an item; the page shows it at once. */
export function useFreeItem() {
	const invalidate = useInvalidateInventory();
	return useInstantSave<Freeing, unknown>({
		failed: () => "The item was not changed",
		onSaved: (_result, { lock }) => toast.success(FREE_TEXT[lock].done),
		refresh: invalidate,
		save: free,
		scope: CRAFTING_KEY,
		views: FREE_VIEWS,
	});
}
