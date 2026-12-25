/**
 * Titan Farm idle pay: ripe crops left standing earn credits and XP by the
 * hour, bigger crops more, two of them add a boost, and so do the farm's
 * buildings (./farm-buildings). What they earned waits on the farm until the
 * player collects it. Shared by the server (which decides) and the web. Zod
 * free.
 */
import type { FarmCropId } from "./farm-catalog";

export interface IdlePay {
	cents: number;
	xp: number;
}

/** What a ripe crop earns an hour. */
export const FARM_IDLE_CROPS: Readonly<Record<FarmCropId, IdlePay>> = {
	cabbage: { cents: 6, xp: 2 },
	corn: { cents: 13, xp: 4 },
	peppers: { cents: 9, xp: 3 },
	pumpkin: { cents: 25, xp: 8 },
	squash: { cents: 4, xp: 1 },
	wheat: { cents: 18, xp: 6 },
};

/** Most idle pay a player collects per UTC day, and most that waits. */
export const FARM_IDLE_DAY: Readonly<IdlePay> = { cents: 500, xp: 200 };

/** Percent a boost adds. */
export const FARM_IDLE_BOOST = 10;

/** The crop that boosts each kind of pay for the whole farm while it is ripe.
 * More of the same crop add nothing. */
export const FARM_IDLE_BOOSTERS: Readonly<Record<keyof IdlePay, FarmCropId>> = {
	cents: "pumpkin",
	xp: "cabbage",
};

/** A ripe crop and the time (ms) it earns from. */
export interface IdleCrop {
	id: FarmCropId;
	since: number;
}

/** The percent buildings add, on a farm without any. */
const NO_BUILDINGS: Readonly<IdlePay> = { cents: 0, xp: 0 };

const HOUR_MS = 3_600_000;
const hours = (since: number, now: number) =>
	Math.max(0, now - since) / HOUR_MS;

function earned(
	crops: readonly IdleCrop[],
	now: number,
	kind: keyof IdlePay,
	buildings: IdlePay
): number {
	const booster = FARM_IDLE_BOOSTERS[kind];
	const boostSince = Math.min(
		...crops.filter((c) => c.id === booster).map((c) => c.since)
	);
	const pay = crops.reduce((sum, { id, since }) => {
		const boosted =
			boostSince === Number.POSITIVE_INFINITY
				? 0
				: hours(Math.max(since, boostSince), now);
		return (
			sum +
			FARM_IDLE_CROPS[id][kind] *
				(hours(since, now) + (boosted * FARM_IDLE_BOOST) / 100)
		);
	}, 0);
	return (pay * (100 + buildings[kind])) / 100;
}

/**
 * What waits on the farm at `now`: the pay kept from before plus what the ripe
 * crops earned since, never more than one day's pay. Holds fractions, so
 * nothing is lost between two settlements; `wholePay` is what can be paid.
 * `buildings` is the percent the farm's buildings add (`buildingBoost`).
 */
export const idleStore = (
	kept: IdlePay,
	crops: readonly IdleCrop[],
	now: number,
	buildings: IdlePay = NO_BUILDINGS
): IdlePay => ({
	cents: Math.min(
		FARM_IDLE_DAY.cents,
		kept.cents + earned(crops, now, "cents", buildings)
	),
	xp: Math.min(FARM_IDLE_DAY.xp, kept.xp + earned(crops, now, "xp", buildings)),
});

/** Whole cents and XP of a store. The small part undoes rounding (29.9999...). */
export const wholePay = ({ cents, xp }: IdlePay): IdlePay => ({
	cents: Math.floor(cents + 1e-6),
	xp: Math.floor(xp + 1e-6),
});

/** What these ripe crops earn an hour together, all boosts included. */
export function idlePerHour(
	ids: readonly FarmCropId[],
	buildings: IdlePay = NO_BUILDINGS
): IdlePay {
	const rate = (kind: keyof IdlePay) => {
		const plain = ids.reduce((sum, id) => sum + FARM_IDLE_CROPS[id][kind], 0);
		const percent = ids.includes(FARM_IDLE_BOOSTERS[kind])
			? 100 + FARM_IDLE_BOOST
			: 100;
		return (((plain * percent) / 100) * (100 + buildings[kind])) / 100;
	};
	return { cents: rate("cents"), xp: rate("xp") };
}
