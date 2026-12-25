// Titan Farm: the rows of the seed, shop and friends sheets, built from the
// server's answers (`/api/farm` and `/api/farm/friends`). Plain mapping only:
// every number comes from the server or the shared catalogue.
import type { FarmFriend, FarmState } from "@hype/contracts/farm";
import {
	buildingBoost,
	FARM_BUILDINGS,
	type FarmBuilding,
} from "@hype/contracts/farm-buildings";
import { FARM_CROPS, type FarmStage } from "@hype/contracts/farm-catalog";
import {
	FARM_IDLE_BOOST,
	FARM_IDLE_BOOSTERS,
	FARM_IDLE_CROPS,
} from "@hype/contracts/farm-idle";
import { farmSoil, nextSoil } from "@hype/contracts/farm-land";
import type { FarmVisit, FarmWorldEntry } from "@hype/contracts/farm-world";

import { UserChip } from "@/components/casino/user-chip";
import {
	countLabel,
	formatCredits,
	formatDate,
	formatNumber,
} from "@/lib/format";
import type { FarmBedRow } from "./farm-beds";
import type { FarmBeltSeed } from "./farm-belt";
import type { FarmShopRow } from "./farm-sheets";
import type { FarmIdleCropRow } from "./farm-sheets-idle";
import type {
	FarmBuildingRow,
	FarmPlotForSale,
	FarmSoilRow,
} from "./farm-sheets-land";
import type { FarmFriendRow } from "./farm-sheets-social";

/** One row a bed, from 1, with the crop that grows in it. */
export function bedRows(
	farm: Pick<FarmState, "beds" | "crops" | "soils">
): FarmBedRow[] {
	return Array.from({ length: farm.beds }, (_, i) => {
		const bed = i + 1;
		const crop = farm.crops.find((c) => c.bed === bed);
		return {
			bed,
			crop: crop ? { id: crop.id, name: crop.name } : null,
			progress: crop?.progress ?? 0,
			ripe: crop?.need === 0,
			soil: farm.soils[i] ?? 0,
			stage: (crop?.stage ?? 0) as FarmStage,
			water: crop?.waterNeeded ?? 0,
		};
	});
}

/** The bed the farm opens on: the first ripe crop, else the first crop, else bed 1. */
export const startBed = (farm: Pick<FarmState, "crop">): number =>
	farm.crop?.bed ?? 1;

/** A farm of the farm world in one line: its harvests and what grows now. */
export function farmFacts({
	beds,
	crops,
	harvests,
}: Pick<FarmWorldEntry, "beds" | "harvests"> & {
	crops: readonly unknown[];
}): string {
	const growing =
		crops.length > 0
			? `${crops.length} of ${countLabel(beds, "bed")} planted`
			: "nothing growing";
	return `${countLabel(harvests, "harvest")}, ${growing}`;
}

/** The watering button on a visit: if it can be pressed and what it says. */
export interface VisitWater {
	open: boolean;
	text: string;
}

/** Null when the visitor is not a friend of the owner. */
export function visitWater({
	crops,
	friend,
}: Pick<FarmVisit, "crops" | "friend">): VisitWater | null {
	if (!friend) {
		return null;
	}
	if (crops.length === 0) {
		return { open: false, text: "Nothing planted" };
	}
	if (friend.wateredToday) {
		return { open: false, text: "Watered today" };
	}
	if (friend.eligibleAt) {
		return {
			open: false,
			text: `Water from ${formatDate(friend.eligibleAt)}`,
		};
	}
	return crops.some((crop) => crop.need > 0)
		? { open: true, text: "Water" }
		: { open: false, text: "Nothing to water" };
}

export function seedRows(farm: FarmState): FarmBeltSeed[] {
	return FARM_CROPS.map((crop) => ({
		count: farm.seeds[crop.id] ?? 0,
		id: crop.id,
		name: crop.name,
		note: `${formatNumber(crop.water)} drips to harvest`,
	}));
}

export function shopRows(farm: FarmState): FarmShopRow[] {
	return FARM_CROPS.map((crop) => ({
		blurb: crop.blurb,
		facts: [
			`${formatNumber(crop.water)} drips to grow`,
			`Pays ${formatCredits(crop.creditsCents, { unit: true })} and ${formatNumber(crop.xp)} XP`,
		],
		id: crop.id,
		name: crop.name,
		owned: farm.seeds[crop.id] ?? 0,
		price: crop.priceCents,
	}));
}

const boostText = (id: string): string | null => {
	if (id === FARM_IDLE_BOOSTERS.cents) {
		return `Adds ${FARM_IDLE_BOOST}% credits to all idle pay while it is ripe.`;
	}
	return id === FARM_IDLE_BOOSTERS.xp
		? `Adds ${FARM_IDLE_BOOST}% XP to all idle pay while it is ripe.`
		: null;
};

/** Percents as words: "50% more credits and 25% more XP". */
function moreText({ cents, xp }: FarmBuilding["boost"]): string {
	if (cents === xp) {
		return `${cents}% more credits and XP`;
	}
	const parts = [
		cents > 0 ? `${cents}% more credits` : null,
		xp > 0 ? `${xp}% more XP` : null,
	];
	return parts.filter((part) => part !== null).join(" and ");
}

/** Every building, what it does and whether the farm has it. */
export const buildingRows = ({
	buildings,
}: Pick<FarmState, "buildings">): FarmBuildingRow[] =>
	FARM_BUILDINGS.map(({ blurb, boost, id, name, priceCents }) => ({
		blurb,
		boost: `Idle pay gives ${moreText(boost)}.`,
		id,
		name,
		owned: buildings.includes(id),
		price: priceCents,
	}));

/** What the farm's buildings add to its idle pay, null without one. */
export const buildingsNote = ({
	buildings,
}: Pick<FarmState, "buildings">): string | null =>
	buildings.length > 0
		? `Your buildings give ${moreText(buildingBoost(buildings))}.`
		: null;

/** What each crop earns an hour once it is ripe, and how many are. */
export const idleCropRows = (farm: FarmState): FarmIdleCropRow[] =>
	FARM_CROPS.map(({ id, name }) => ({
		boost: boostText(id),
		id,
		name,
		pay: `${formatCredits(FARM_IDLE_CROPS[id].cents, { unit: true })} and ${formatNumber(FARM_IDLE_CROPS[id].xp)} XP an hour`,
		ripe: farm.crops.filter((crop) => crop.id === id && crop.need === 0).length,
	}));

/** Whether collecting the idle pay pays anything now. */
export const canCollectIdle = ({ idle }: FarmState): boolean =>
	idle.collect.cents > 0 || idle.collect.xp > 0;

/** What the farm earns now, or what holds its idle pay back. */
export function idleStatus(farm: FarmState): string {
	const { idle, week } = farm;
	if (idle.waiting.cents + idle.waiting.xp > 0 && !canCollectIdle(farm)) {
		return idle.waiting.cents > 0 &&
			idle.today.cents < idle.perDay.cents &&
			week.paidCents >= week.capCents
			? `You reached this week's farm limit. It resets ${formatDate(week.resetsAt)}.`
			: "You collected all of today's idle pay. A new day starts at 00:00 UTC.";
	}
	if (idle.perHour.cents === 0) {
		return "No crop is ripe now.";
	}
	return `Your ripe crops earn ${formatCredits(Math.floor(idle.perHour.cents), { unit: true })} and ${formatNumber(Math.floor(idle.perHour.xp))} XP an hour.`;
}

/** Today's idle pay against the limit, and how much can wait. */
export const idleNote = ({ idle }: FarmState): string =>
	`Collected today: ${formatCredits(idle.today.cents, { unit: true })} of ${formatCredits(idle.perDay.cents, { unit: true })} and ${formatNumber(idle.today.xp)} of ${formatNumber(idle.perDay.xp)} XP. At most one day's pay can wait.`;

/** The next plot of land, as the Land menu shows it. */
export const landRow = ({ land }: FarmState): FarmPlotForSale | null =>
	land ? { bed: land.bed, price: land.priceCents } : null;

/** The soil of every bed and the one it can have next. */
export function soilRows(farm: FarmState): FarmSoilRow[] {
	return farm.soils.map((tier, i) => {
		const bed = i + 1;
		const soil = farmSoil(tier);
		const next = nextSoil(tier);
		return {
			bed,
			cropId: farm.crops.find((c) => c.bed === bed)?.id ?? null,
			lessWater: soil.lessWater,
			next: next
				? {
						lessWater: next.soil.lessWater,
						name: next.soil.name,
						price: next.soil.priceCents,
						tier: next.tier,
					}
				: null,
			soil: soil.name,
		};
	});
}

/** A friend whose follow is too new can be watered from `eligibleAt` on. */
export function friendRow(friend: FarmFriend): FarmFriendRow {
	return {
		crop: friend.crop ? { id: friend.crop.id, name: friend.crop.name } : null,
		growing: friend.growing,
		id: friend.steamId,
		lockedLabel: friend.eligibleAt
			? `From ${formatDate(friend.eligibleAt)}`
			: undefined,
		name: friend.name,
		stageName: friend.crop?.stageName,
		watered: friend.wateredToday,
		who: (
			<UserChip
				user={{
					avatar: friend.avatar,
					id: friend.steamId,
					name: friend.name,
					nameColor: "",
					steamId: friend.steamId,
				}}
			/>
		),
	};
}

/** The line under the friends list: today's count and when the day turns. */
export const friendsNote = (today: number, perDay: number) =>
	`${formatNumber(today)} of ${formatNumber(perDay)} friends watered today. A new day starts at 00:00 UTC.`;

/** The daily sheet's words for a check-in that gives `seeds` seeds of one crop. */
export function checkInSeedText(seeds: number) {
	const count = countLabel(seeds, "seed");
	return {
		count,
		lead: `Check in once a day for bonus drips and ${seeds === 1 ? "a seed" : count}.`,
	};
}

/** The line under the shop: what the farm paid this week against the cap. */
export const weekNote = (farm: FarmState) =>
	`Farm pay this week ${formatCredits(farm.week.paidCents, { unit: true })} of ${formatCredits(farm.week.capCents, { unit: true })}. Resets ${formatDate(farm.week.resetsAt)}.`;
