// The player's farm as the website and the game see it (`FarmState`), built
// from the plot, the week's paid credits and the server's clock only.
import type { FarmCropState, FarmState } from "@hype/contracts/farm";
import { ownedBuildings } from "@hype/contracts/farm-buildings";
import {
	dripsAt,
	FARM_DRIP_SECONDS,
	FARM_RULES,
	FARM_STAGES,
	farmCrop,
	farmDay,
	farmProgress,
	farmStage,
	farmWeekState,
	fullInSeconds,
	nextDripInSeconds,
	nextUtcDay,
} from "@hype/contracts/farm-catalog";
import { nextLand } from "@hype/contracts/farm-land";
import {
	type Beds,
	bedsOf,
	cropNeed,
	cropsOf,
	isRipe,
	leadCrop,
	soilOf,
	stillNeeds,
} from "./crops";
import { idleState } from "./idle";
import {
	clockOf,
	type Plot,
	type PlotCrop,
	type Session,
	seedBag,
} from "./plot";
import { paidThisWeek } from "./weekly-pay";

export function cropState(plot: Beds, crop: PlotCrop): FarmCropState {
	const def = farmCrop(crop.cropId);
	const waterNeeded = cropNeed(plot, crop);
	const stage = farmStage(crop.water, waterNeeded);
	return {
		bed: crop.bed,
		id: def.id,
		name: def.name,
		need: stillNeeds(plot, crop),
		plantedAt: crop.plantedAt.toISOString(),
		progress: farmProgress(crop.water, waterNeeded),
		stage,
		stageName: FARM_STAGES[stage],
		// Better soil under a grown crop can leave it with more than it needs.
		water: Math.min(crop.water, waterNeeded),
		waterNeeded,
	};
}

const countToday = (day: string, count: number, now: Date) =>
	day === farmDay(now) ? count : 0;

export function farmState(plot: Plot, paidCents: number, now: Date): FarmState {
	const ms = now.getTime();
	const clock = dripsAt(clockOf(plot), ms);
	const crops = cropsOf(plot);
	const lead = leadCrop(plot);
	const beds = bedsOf(plot);
	return {
		beds,
		bonusCap: FARM_RULES.bonusCap,
		buildings: ownedBuildings(plot.buildings),
		canHarvest: crops.some((crop) => isRipe(plot, crop)),
		checkIn: {
			done: plot.checkInDay === farmDay(now),
			nextAt: nextUtcDay(now).toISOString(),
		},
		crop: lead ? cropState(plot, lead) : null,
		crops: crops.map((crop) => cropState(plot, crop)),
		dripCap: FARM_RULES.regenCap,
		dripSeconds: FARM_DRIP_SECONDS,
		drips: clock.drips,
		finds: {
			perDay: FARM_RULES.playFindsPerDay,
			today: countToday(plot.findDay, plot.findCount, now),
		},
		friends: {
			perDay: FARM_RULES.friendsPerDay,
			today: countToday(plot.friendDay, plot.friendCount, now),
		},
		fullInSeconds: fullInSeconds(clock, ms),
		harvests: plot.harvests,
		idle: idleState(plot, paidCents, now),
		land: nextLand(beds),
		nextDripInSeconds: nextDripInSeconds(clock, ms),
		seeds: seedBag(plot),
		serverTime: now.toISOString(),
		soils: Array.from({ length: beds }, (_, i) => soilOf(plot, i + 1)),
		week: farmWeekState(paidCents, now),
	};
}

/** `farmState` with the week's paid credits read from the database. */
export async function loadFarmState(
	plot: Plot,
	now: Date,
	session?: Session
): Promise<FarmState> {
	return farmState(plot, await paidThisWeek(plot.userId, now, session), now);
}
