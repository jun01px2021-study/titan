// The support missions of a rolled mission (#1660): Sentry Busters in every
// wave, and Snipers, Spies and Engineers who take turns, as Valve does it.

import type { Dice } from "@/lib/randomize/dice";

import { spotsOf } from "../map-spots";
import {
	type MissionEntry,
	newMissionEntry,
	type Objective,
	type Spawner,
} from "../mission";
import { type Level, plain, stock } from "../presets/ready";
import { toStep } from "./balance";

type Range = readonly [low: number, high: number];
type Guest = Exclude<Objective, "DestroySentries">;

interface Support {
	/** Seconds between Sentry Busters. */
	busters: Range;
	/** Seconds between groups of the others. */
	cooldown: Range;
	engineers: number;
	/** The first wave with any of the others. */
	first: number;
	/** How many times Snipers, Spies or Engineers come by. */
	guests: Range;
	snipers: Range;
	spies: Range;
}

const SUPPORT: Readonly<Record<Level, Support>> = {
	advanced: {
		busters: [20, 30],
		cooldown: [25, 45],
		engineers: 1.2,
		first: 2,
		guests: [3, 5],
		snipers: [2, 3],
		spies: [2, 4],
	},
	expert: {
		busters: [20, 25],
		cooldown: [20, 35],
		engineers: 1.5,
		first: 1,
		guests: [4, 6],
		snipers: [2, 5],
		spies: [3, 6],
	},
	intermediate: {
		busters: [27, 35],
		cooldown: [30, 50],
		engineers: 0.6,
		first: 2,
		guests: [2, 4],
		snipers: [1, 2],
		spies: [2, 3],
	},
	normal: {
		busters: [35, 45],
		cooldown: [40, 60],
		engineers: 0,
		first: 3,
		guests: [2, 3],
		snipers: [1, 2],
		spies: [1, 2],
	},
};

/** The maps with places for a robot's sentry gun in Valve's missions. */
const ENGINEER_MAPS: ReadonlySet<string> = new Set([
	"mvm_bigrock",
	"mvm_rottenburg",
]);
const BUSTER_POINT = "spawnbot_mission_sentry_buster";

function whereFor(objective: Objective, map: string): string[] {
	const { points, robots } = spotsOf(map);
	const own: Readonly<Record<Objective, string>> = {
		DestroySentries: BUSTER_POINT,
		Engineer: "",
		Sniper: "spawnbot_mission_sniper",
		Spy: "spawnbot_mission_spy",
	};
	const start = own[objective];
	const near = start ? points.filter((point) => point.startsWith(start)) : [];
	return near.length > 0 ? near : [...robots];
}

const seconds = (dice: Dice, [low, high]: Range) =>
	String(toStep(dice.int(low, high), 5));

function guestSpawner(dice: Dice, guest: Guest): Spawner {
	switch (guest) {
		case "Engineer":
			return stock("Engineer_Sentry_Teleporter");
		case "Spy":
			return plain("Spy", { skill: "Expert" });
		default:
			return dice.weighted(
				[
					plain("Sniper", { skill: "Hard" }),
					stock("Sniper_Sydney_Sleeper"),
					stock("Sniper_Razorback"),
				],
				({ template }) => (template ? 1 : 3)
			);
	}
}

const countOf = (dice: Dice, guest: Guest, { snipers, spies }: Support) => {
	if (guest === "Engineer") {
		return 1;
	}
	return dice.int(...(guest === "Spy" ? spies : snipers));
};

function pickGuest(
	dice: Dice,
	support: Support,
	map: string,
	before: Guest | undefined
): Guest {
	const engineers = ENGINEER_MAPS.has(map.trim().toLowerCase())
		? support.engineers
		: 0;
	const guests: readonly (readonly [Guest, number])[] = [
		["Sniper", 3],
		["Spy", 3],
		["Engineer", engineers],
	];
	return dice.weighted(
		guests.filter(([guest]) => guest !== before),
		([, weight]) => weight
	)[0];
}

export function supportEntries(
	dice: Dice,
	level: Level,
	waves: number,
	map: string
): MissionEntry[] {
	const support = SUPPORT[level];
	const entry = (patch: Partial<MissionEntry>): MissionEntry => ({
		...newMissionEntry(),
		...patch,
	});
	const busters = entry({
		beginAtWave: "1",
		cooldownTime: seconds(dice, support.busters),
		desiredCount: "1",
		initialCooldown: seconds(dice, [5, 20]),
		objective: "DestroySentries",
		runForWaves: String(waves),
		spawner: stock("SentryBuster"),
		where: whereFor("DestroySentries", map),
	});
	const first = Math.min(support.first, waves);
	const open = waves - first + 1;
	const visits = Math.min(open, dice.int(...support.guests));
	let before: Guest | undefined;
	const guests = Array.from({ length: visits }, (_, visit) => {
		const guest = pickGuest(dice, support, map, before);
		before = guest;
		const begin = first + Math.floor((visit * open) / visits);
		const run = Math.min(waves - begin + 1, dice.int(1, 2));
		return entry({
			beginAtWave: String(begin),
			cooldownTime: seconds(dice, support.cooldown),
			desiredCount: String(countOf(dice, guest, support)),
			initialCooldown: seconds(dice, [15, 45]),
			objective: guest,
			runForWaves: String(run),
			spawner: guestSpawner(dice, guest),
			where: whereFor(guest, map),
		});
	});
	return [busters, ...guests];
}
