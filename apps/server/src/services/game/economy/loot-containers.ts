// The containers players search on a map: trash bags (#339) and cardboard boxes
// (#179). titan-supply puts them on the map and reports each search as
// `economy.loot` with the container as kind and source; the roll is made here.
import { randomInt } from "@hype/db/lib/fair";

import type { EventCtx } from "../core/registry";
import type { Reward } from "../core/rewards";
import { dropEggs } from "./egg-drops";
import {
	type Granted,
	gemPickup,
	giveItem,
	rollRandomItem,
	rollTradingCard,
} from "./loot-rolls";

export type ContainerKind = "cardboardBox" | "trashBag";
export type ContainerFind = "card" | "gems" | "item" | "xp";

interface Container {
	/** Searches per player and hour that give something. */
	hourlyCap: number;
	/** The loot table: how often each find comes, out of their sum. */
	odds: Readonly<Record<ContainerFind, number>>;
	/** Base XP of an `xp` find, both ends included. */
	xp: { max: number; min: number };
}

/**
 * Everything to tune, per container. Bags are common and hold little; boxes
 * are rarer and better. At its cap a player finds under one card and under one
 * item per hour in each. A `gems` find is a gem pickup: gems or a lucky coin.
 */
export const CONTAINERS: Readonly<Record<ContainerKind, Container>> = {
	cardboardBox: {
		hourlyCap: 6,
		odds: { card: 15, gems: 35, item: 10, xp: 40 },
		xp: { max: 1000, min: 250 },
	},
	trashBag: {
		hourlyCap: 10,
		odds: { card: 8, gems: 38, item: 4, xp: 50 },
		xp: { max: 500, min: 100 },
	},
};

/** What one search finds; `roll(min, max)` draws from [min, max). */
export function rollContainer(
	kind: ContainerKind,
	roll = randomInt
): ContainerFind {
	const odds = Object.entries(CONTAINERS[kind].odds) as [
		ContainerFind,
		number,
	][];
	let left = roll(
		0,
		odds.reduce((sum, [, weight]) => sum + weight, 0)
	);
	for (const [find, weight] of odds) {
		if (left < weight) {
			return find;
		}
		left -= weight;
	}
	return "xp";
}

/** Rolls one searched container into `rewards`; returns why it was empty, if so. */
export async function containerLoot(
	ctx: EventCtx,
	kind: ContainerKind,
	rewards: Reward[],
	granted: Granted
): Promise<string | undefined> {
	if (ctx.steamId) {
		// On top of the find below (#2001).
		await dropEggs(ctx, "container", [ctx.steamId]);
	}
	switch (rollContainer(kind)) {
		case "card":
			return giveItem(await rollTradingCard(ctx), rewards, granted);
		case "item":
			return giveItem(await rollRandomItem(ctx), rewards, granted);
		case "gems":
			await gemPickup(ctx, rewards, granted);
			return;
		default: {
			const { max, min } = CONTAINERS[kind].xp;
			rewards.push({
				baseMilliXp: randomInt(min, max + 1) * 1000,
				kind: "xp",
				reason: `loot:${kind}`,
			});
		}
	}
}
