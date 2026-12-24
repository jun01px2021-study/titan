"use client";

import type { OwnedWearablesResponse } from "@hype/contracts/inventory";
import type { SetServerPresetResponse } from "@hype/contracts/loadout-presets";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LOADOUTS_KEY } from "@/components/tf2/loadouts/loadout-keys";
import { useHydrated } from "@/hooks/use-hydrated";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { instantView, useInstantSave } from "@/lib/instant-save";
import { toast } from "@/lib/toast";
import { PRESETS } from "./constants";
import { INVENTORY_KEY, useInvalidateInventory } from "./hooks";
import {
	editPreset,
	emptied,
	type SlotChanges,
	showAnswers,
	showServerPreset,
	showSlots,
	showWorn,
} from "./loadout-changes";
import type {
	LoadoutResponse,
	LoadoutSlotResponse,
	LoadoutSlotView,
} from "./types";

export const LOADOUT_KEY = [...INVENTORY_KEY, "loadout"] as const;
const OWNED_KEY = [...INVENTORY_KEY, "loadout-owned"] as const;

/** Every slot of the eight loadouts, and the one in use. */
export const useLoadout = () =>
	useQuery({
		queryFn: () => api.get<LoadoutResponse>("/api/inventory/loadout"),
		queryKey: LOADOUT_KEY,
	});

const byItem = ({ activePreset, items }: OwnedWearablesResponse) => ({
	activePreset,
	items: new Map(items.map((item) => [item.itemId, item])),
});

/**
 * The player's items that can be equipped, by item id, and where each is
 * worn (#1498). Undefined until known, when signed out, and until the caller
 * has hydrated: a part that hydrates after another has the answer would draw a
 * button the server did not (#1931).
 */
export function useOwnedWearables() {
	const { data: me } = useMe();
	const hydrated = useHydrated();
	const { data } = useQuery({
		enabled: Boolean(me),
		queryFn: () =>
			api.get<OwnedWearablesResponse>("/api/inventory/loadout/owned"),
		queryKey: OWNED_KEY,
		select: byItem,
		// One read serves every tile of the shop's pages.
		staleTime: 30_000,
	});
	return hydrated ? data : undefined;
}

/** One slot after the other: they change the same loadout. */
async function sendSlots({ changes, preset }: SlotChanges) {
	const answers: LoadoutSlotView[] = [];
	for (const { body, slot } of changes) {
		const path = `/api/inventory/loadout/${preset}/${slot.slot}`;
		// biome-ignore lint/performance/noAwaitInLoops: one at a time on purpose.
		const { slot: answer } = await (body
			? api.put<LoadoutSlotResponse>(path, body)
			: api.delete<LoadoutSlotResponse>(path));
		answers.push(answer);
	}
	return answers;
}

const SLOT_VIEWS = [
	instantView<LoadoutResponse, SlotChanges, LoadoutSlotView[]>({
		queryKey: LOADOUT_KEY,
		saved: showAnswers,
		show: showSlots,
	}),
	instantView<OwnedWearablesResponse, SlotChanges, LoadoutSlotView[]>({
		queryKey: OWNED_KEY,
		show: showWorn,
	}),
];

/** Fill or empty loadout slots: shown at once, put back when it fails. */
export function useSaveSlots(
	onSaved?: (answers: LoadoutSlotView[], vars: SlotChanges) => void
) {
	const refresh = useInvalidateInventory();
	return useInstantSave<SlotChanges, LoadoutSlotView[]>({
		failed: ({ changes: [first, second] }) =>
			first && !second
				? `${first.slot.label} was not changed`
				: "Your loadout was not fully changed",
		onSaved,
		refresh,
		save: sendSlots,
		scope: LOADOUT_KEY,
		views: SLOT_VIEWS,
	});
}

const showActive = <T extends { activePreset: number }>(
	data: T,
	activePreset: number
): T => ({ ...data, activePreset });

const ACTIVE_VIEWS = [LOADOUT_KEY, OWNED_KEY].map((queryKey) =>
	instantView<LoadoutResponse | OwnedWearablesResponse, number>({
		queryKey,
		show: showActive,
	})
);

/** The preset's TF2 loadouts (#1726) change with it. */
function useRefreshPresets() {
	const queryClient = useQueryClient();
	const refresh = useInvalidateInventory();
	return () => {
		queryClient.invalidateQueries({ queryKey: LOADOUTS_KEY });
		refresh();
	};
}

/** Use another preset. */
export function useSetActivePreset() {
	const refresh = useRefreshPresets();
	return useInstantSave<number, unknown>({
		failed: (preset) => `You did not switch to preset ${PRESETS[preset]}`,
		onSaved: (_result, preset) =>
			toast.success(`Current preset set to ${PRESETS[preset]}`),
		refresh,
		save: (preset) => api.patch("/api/inventory/loadout/active", { preset }),
		scope: LOADOUT_KEY,
		views: ACTIVE_VIEWS,
	});
}

const SERVER_VIEWS = [
	instantView<LoadoutResponse, SetServerPresetResponse>({
		queryKey: LOADOUT_KEY,
		show: showServerPreset,
	}),
];

/** Tie a preset to a game server (#169); null uses the current preset there again. */
export function useSetServerPreset() {
	const refresh = useInvalidateInventory();
	return useInstantSave<SetServerPresetResponse, unknown>({
		failed: () => "The preset of that server was not changed",
		refresh,
		save: ({ preset, serverId }) =>
			api.put(`/api/inventory/loadout/servers/${serverId}`, { preset }),
		scope: LOADOUT_KEY,
		views: SERVER_VIEWS,
	});
}

const CLEAR_VIEWS = [
	instantView<LoadoutResponse, number>({
		queryKey: LOADOUT_KEY,
		saved: (data, preset) => editPreset(data, preset, emptied),
		// Its button shows it is working: the slots empty once they are.
		show: (data) => data,
	}),
];

/** Empty every slot of a preset. */
export function useClearPreset() {
	const refresh = useRefreshPresets();
	return useInstantSave<number, unknown>({
		failed: (preset) => `Preset ${PRESETS[preset]} was not cleared`,
		onSaved: (_result, preset) =>
			toast.success(`Preset ${PRESETS[preset]} cleared`),
		refresh,
		save: (preset) => api.delete(`/api/inventory/loadout/${preset}`),
		scope: LOADOUT_KEY,
		views: CLEAR_VIEWS,
	});
}
