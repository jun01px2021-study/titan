// The creation kinds the server stores: loadouts (the shared contract, where
// its browse filter looks, and the item catalog check) and MvM missions (a
// .pop file the Mission Maker writes; the contract's checks are all it
// needs). A kind is added here together with its routes and its screens.

import { loadoutContract } from "@hype/contracts/tf2-creations/loadout";
import { missionContract } from "@hype/contracts/tf2-creations/mission";

import { createClassItems } from "../catalog/class-items";
import { tf2JsonSource } from "../catalog/source";
import { loadoutChanged, loadoutRemoved } from "./active";
import type { CreationKindConfig } from "./kind";
import {
	checkLoadoutAgainstCatalog,
	type LoadoutItemData,
} from "./loadout-check";
import { createLookData } from "./look-data";
import { type CreationService, createCreationService } from "./service";
import { withoutLostTaunts } from "./titan-taunts";

export function loadoutKind(
	data: LoadoutItemData
): CreationKindConfig<typeof loadoutContract> {
	return {
		check: (payload) => checkLoadoutAgainstCatalog(data, payload),
		contract: loadoutContract,
		filterPaths: { class: "payload.class" },
		fit: async (payload, userId) => {
			const [kept = payload] = await withoutLostTaunts(userId, [payload]);
			return kept;
		},
		onChange: loadoutChanged,
		onRemove: loadoutRemoved,
	};
}

export const missionKind: CreationKindConfig<typeof missionContract> = {
	contract: missionContract,
	filterPaths: {},
};

let loadouts: CreationService | undefined;
let missions: CreationService | undefined;

/** The running server's loadout service, over its one TF2 file source. */
export function loadoutService(): CreationService {
	if (!loadouts) {
		const source = tf2JsonSource();
		loadouts = createCreationService(
			loadoutKind({
				catalog: createClassItems(source),
				looks: createLookData(source),
			})
		);
	}
	return loadouts;
}

/** The running server's MvM mission service (#919). */
export function missionService(): CreationService {
	missions ??= createCreationService(missionKind);
	return missions;
}
