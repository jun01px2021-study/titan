// The farm as the plugin shows it: the website's `FarmState` flattened into
// the game contract's `FarmGameState` (ripext reads it key by key).
import type { FarmCropState, FarmState } from "@hype/contracts/farm";
import { FARM_CROPS } from "@hype/contracts/farm-catalog";
import type { FarmGameState } from "@hype/game-contract";

import type { Plot, Session } from "../../farm/plot";
import { loadFarmState } from "../../farm/state";

const percent = (crop: FarmCropState) => Math.floor(crop.progress * 100);

export function toGameState(state: FarmState): FarmGameState {
	const { crop } = state;
	return {
		beds: state.beds,
		bonusCap: state.bonusCap,
		canHarvest: state.canHarvest,
		checkedInToday: state.checkIn.done,
		cropId: crop?.id ?? "",
		cropName: crop?.name ?? "",
		crops: state.crops.map((c) => ({
			bed: c.bed,
			id: c.id,
			name: c.name,
			progressPct: percent(c),
			ripe: c.need === 0,
			stageName: c.stageName,
			water: c.water,
			waterNeeded: c.waterNeeded,
		})),
		dripCap: state.dripCap,
		dripSeconds: state.dripSeconds,
		drips: state.drips,
		fullIn: state.fullInSeconds,
		hasCrop: crop !== null,
		nextDripIn: state.nextDripInSeconds ?? 0,
		progressPct: crop ? percent(crop) : 0,
		seeds: FARM_CROPS.map((c) => ({
			count: state.seeds[c.id] ?? 0,
			id: c.id,
			name: c.name,
		})),
		stage: crop?.stage ?? 0,
		stageName: crop?.stageName ?? "",
		water: crop?.water ?? 0,
		waterNeeded: crop?.waterNeeded ?? 0,
		weekCapCents: state.week.capCents,
		weekPaidCents: state.week.paidCents,
	};
}

export async function gameFarmState(
	plot: Plot,
	now: Date,
	session: Session
): Promise<FarmGameState> {
	return toGameState(await loadFarmState(plot, now, session));
}
