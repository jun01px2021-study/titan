// What the loadout page shows (#2024): the presets in the player's order and
// what each holds, for everyone and per class. Only slots with something in
// them are sent, so a long list of presets stays small.
import type { LoadoutSlotView } from "@hype/contracts/inventory";
import {
	type LoadoutPresetsResponse,
	presetOfLayer,
} from "@hype/contracts/loadout-presets";
import type { mongoose } from "@hype/db";

import { slotDefs, slotViews } from "../loadout-read";
import { serverPresetsOf } from "../loadout-servers";
import { presetView, readPresets } from "./list";

interface PresetOwner {
	gameSettings?: { loadoutPreset?: number | null } | null;
	serverPresets?: unknown;
	userId: mongoose.Types.ObjectId;
}

export async function presetsView(
	profile: PresetOwner,
	pets: boolean
): Promise<LoadoutPresetsResponse> {
	const { userId } = profile;
	const [list, { rows, viewOf }] = await Promise.all([
		readPresets(userId),
		slotViews(userId, {}),
	]);
	const slots = slotDefs(pets);
	const defOf = new Map(slots.map((def) => [def.slot, def]));
	const known = new Set(list.presets.map(({ id }) => id));
	const layers: Record<string, LoadoutSlotView[]> = {};
	for (const { preset: layer, slot } of rows) {
		const def = defOf.get(slot);
		if (!(def && known.has(presetOfLayer(layer)))) {
			continue;
		}
		const view = viewOf(def, layer);
		if (view.item || view.random) {
			layers[layer] = [...(layers[layer] ?? []), view];
		}
	}
	return {
		activePreset: profile.gameSettings?.loadoutPreset ?? 0,
		layers,
		presets: list.presets.map(presetView),
		randomPreset: list.randomPreset,
		serverPresets: serverPresetsOf(profile) ?? {},
		slots,
	};
}
