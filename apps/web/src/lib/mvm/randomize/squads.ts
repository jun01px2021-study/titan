// The squads of one rolled wave (#1660): small robots one after the other,
// giants and tanks on a clock of their own, and help in the background. They
// wait for squads of their own kind only, so each kind can be rolled again
// while the others stay.

import type { Dice } from "@/lib/randomize/dice";

import type { WaveSpawn } from "../mission";
import { type Level, type Numbers, send, sendTanks } from "../presets/ready";
import { about, along, BALANCE, skillAt, toStep } from "./balance";
import { BOSS_NAME, TANK_NAME, type Unit } from "./cast";
import { fitting, type Share, type Theme } from "./themes";

/** The wave the squads are for. */
export interface Place {
	/** From 0, the mission's first wave, to 1, its last. */
	at: number;
	level: Level;
	tanks: boolean;
	theme: Theme;
}

/** What comes besides the small robots. */
export type BigKind = "boss" | "giants" | "none" | "tank" | "tankAndGiants";

/** Gives a name nothing else in the wave has. */
export type Naming = (name: string) => string;

export function namingFor(taken: readonly string[]): Naming {
	const names = new Set(taken.map((name) => name.trim().toLowerCase()));
	return (name) => {
		let free = name;
		for (let n = 2; names.has(free.toLowerCase()); n += 1) {
			free = `${name} ${n}`;
		}
		names.add(free.toLowerCase());
		return free;
	};
}

export const hardOf = ({ at, level }: Place): number =>
	along(BALANCE[level].hard, at);

const pickUnit = (dice: Dice, shares: readonly Share[]): Unit =>
	dice.weighted(shares, ({ weight }) => weight).unit;

/** That many different units, or all there are. */
function pickUnits(
	dice: Dice,
	shares: readonly Share[],
	count: number
): Unit[] {
	const picked: Unit[] = [];
	let left = shares;
	while (picked.length < count && left.length > 0) {
		const unit = pickUnit(dice, left);
		picked.push(unit);
		left = left.filter((share) => share.unit !== unit);
	}
	return picked;
}

const MOST_ALIVE = 12;

/** How many of a unit come, that all weigh about `weight` together. */
function crowdNumbers(
	dice: Dice,
	{ cost, size }: Unit,
	weight: number,
	hard: number
): Omit<Numbers, "first"> {
	if (size > 1) {
		const groups = Math.max(2, Math.round(weight / (cost * size)));
		const alive = Math.min(groups, Math.floor(MOST_ALIVE / size));
		return {
			alive: alive * size,
			credits: 0,
			every: dice.int(8, 12),
			together: size,
			total: groups * size,
		};
	}
	// Light robots come in packs, heavy ones by two.
	const together = Math.max(2, Math.round(dice.int(4, 5) / Math.max(1, cost)));
	const groups = Math.max(2, Math.round(weight / (cost * together)));
	return {
		alive: Math.min(
			groups * together,
			hard > 0.45 ? MOST_ALIVE - (MOST_ALIVE % together) : together * 2
		),
		credits: 0,
		every: dice.int(5, 9),
		together,
		total: groups * together,
	};
}

type Timing = Partial<Pick<WaveSpawn, "waitForAllDead" | "waitForAllSpawned">>;

/** When a squad comes after the one before it. */
function crowdTiming(
	dice: Dice,
	hard: number,
	before: string | undefined
): { first: number; waits: Timing } {
	if (!before) {
		return { first: 0, waits: {} };
	}
	if (dice.chance(0.2 * (1 - hard))) {
		return { first: dice.int(3, 6), waits: { waitForAllDead: before } };
	}
	if (dice.chance(0.25 + hard * 0.3)) {
		return { first: dice.int(12, 25), waits: {} };
	}
	return { first: dice.int(4, 10), waits: { waitForAllSpawned: before } };
}

/** With giants or a tank around, fewer small robots come. */
const BESIDE_BIG = 0.8;
/** What a squad weighs, more or less. */
const SQUAD_WEIGHT = 18;
const MOST_SQUADS = 5;

export function crowdSquads(
	dice: Dice,
	place: Place,
	naming: Naming,
	besideBig: boolean
): WaveSpawn[] {
	const { at, level, theme } = place;
	const hard = hardOf(place);
	const all =
		along(BALANCE[level].crowd, at) *
		(besideBig ? BESIDE_BIG / Math.sqrt(theme.big) : 1);
	const count = Math.round(all / SQUAD_WEIGHT + dice.next());
	const units = pickUnits(
		dice,
		fitting(theme.crowd, hard, 4),
		Math.min(MOST_SQUADS, Math.max(2, count))
	);
	let before: string | undefined;
	return units.map((unit) => {
		const name = naming(unit.name);
		const { first, waits } = crowdTiming(dice, hard, before);
		before = name;
		const weight = about(dice, all / units.length, 0.15);
		return send(
			unit.make(skillAt(hard)),
			{ ...crowdNumbers(dice, unit, weight, hard), first },
			{ name, ...waits }
		);
	});
}

/** One squad of small robots, about a third of its wave. */
export function crowdSquad(
	dice: Dice,
	place: Place,
	naming: Naming
): WaveSpawn {
	const hard = hardOf(place);
	const unit = pickUnit(dice, fitting(place.theme.crowd, hard, 4));
	const weight = about(
		dice,
		along(BALANCE[place.level].crowd, place.at) / 3,
		0.2
	);
	return send(
		unit.make(skillAt(hard)),
		crowdNumbers(dice, unit, weight, hard),
		{
			name: naming(unit.name),
		}
	);
}

const MOST_GIANTS = 12;

function giantNumbers(
	dice: Dice,
	{ cost, size }: Unit,
	weight: number,
	hard: number
): Omit<Numbers, "first"> {
	const most = Math.max(1, Math.floor(MOST_GIANTS / size));
	const groups = Math.min(
		most,
		Math.max(1, Math.round(weight / (cost * size)))
	);
	const pairs = size === 1 && groups > 3 && dice.chance(hard);
	const together = pairs ? 2 : size;
	const total = pairs ? toStep(groups, 2) : groups * size;
	const alive = hard > 0.5 && size < 4 ? 2 : 1;
	return {
		alive: Math.min(total, together * alive),
		credits: 0,
		every: dice.int(12, hard > 0.5 ? 20 : 26),
		together,
		total,
	};
}

function giantSquads(
	dice: Dice,
	place: Place,
	naming: Naming,
	share: number
): WaveSpawn[] {
	const { at, level, theme } = place;
	const hard = hardOf(place);
	const all = about(dice, along(BALANCE[level].giants, at), 0.15) * share;
	const count = Math.min(3, 1 + Math.floor(all / 2.5));
	const units = pickUnits(dice, fitting(theme.giants, hard, 3), count);
	let before: string | undefined;
	return units.map((unit) => {
		const name = naming(unit.name);
		const after = before && dice.chance(0.6) ? before : undefined;
		const first = before && !after ? dice.int(35, 60) : dice.int(10, 25);
		before = name;
		return send(
			unit.make(skillAt(hard)),
			{ ...giantNumbers(dice, unit, all / units.length, hard), first },
			after ? { name, waitForAllSpawned: after } : { name }
		);
	});
}

const HEALTH_STEP = 1000;

function tankSquads(dice: Dice, place: Place, naming: Naming): WaveSpawn[] {
	const { at, level } = place;
	const full = along(BALANCE[level].tankHealth, at);
	const two = at > 0.6 && level !== "normal" && dice.chance(0.5);
	const health = () =>
		String(toStep(about(dice, two ? full * 0.8 : full, 0.1), HEALTH_STEP));
	const name = naming(TANK_NAME);
	const tank = sendTanks(
		// The last wave's tank has the final look.
		{ health: health(), ...(at === 1 ? { skin: "1" } : {}) },
		{ credits: 0, first: dice.int(8, 30) },
		{ name }
	);
	if (!two) {
		return [tank];
	}
	const second = sendTanks(
		{ health: health() },
		{ credits: 0, first: dice.int(40, 60) },
		{ name: naming(TANK_NAME), waitForAllSpawned: name }
	);
	return [tank, second];
}

const BOSS_HEALTH: Readonly<Record<Level, number>> = {
	advanced: 24_000,
	expert: 32_000,
	intermediate: 17_000,
	normal: 11_000,
};

/** One giant with a health bar. */
function bossSquad(dice: Dice, place: Place, naming: Naming): WaveSpawn {
	const spawner = pickUnit(dice, place.theme.bosses).make("Expert");
	const health = about(dice, BOSS_HEALTH[place.level], 0.15);
	return send(
		spawner.kind === "bot"
			? {
					...spawner,
					attributes: ["UseBossHealthBar"],
					health: String(toStep(health, HEALTH_STEP)),
				}
			: spawner,
		{
			alive: 1,
			credits: 0,
			every: 0,
			first: dice.int(20, 40),
			together: 1,
			total: 1,
		},
		{ name: naming(BOSS_NAME) }
	);
}

export function bigSquads(
	dice: Dice,
	place: Place,
	naming: Naming,
	kind: BigKind
): WaveSpawn[] {
	const share = place.theme.big;
	switch (kind) {
		case "boss":
			return [
				bossSquad(dice, place, naming),
				...giantSquads(dice, place, naming, share * 0.4),
			];
		case "giants":
			return giantSquads(dice, place, naming, share);
		case "tank":
			return tankSquads(dice, place, naming);
		case "tankAndGiants":
			return [
				...tankSquads(dice, place, naming),
				...giantSquads(dice, place, naming, share * 0.6),
			];
		default:
			return [];
	}
}

/** One squad of giants, or a tank. */
export function bigSquad(dice: Dice, place: Place, naming: Naming): WaveSpawn {
	const kind = place.tanks && dice.chance(0.25) ? "tank" : "giants";
	const [squad] = bigSquads(dice, place, naming, kind);
	if (!squad) {
		throw new Error("No giants to send");
	}
	return squad;
}

/** Robots that keep coming until the wave is won. They pay nothing. */
export function helperSquad(dice: Dice, place: Place): WaveSpawn {
	const hard = hardOf(place);
	const unit = pickUnit(dice, place.theme.helpers);
	return send(
		unit.make(skillAt(hard)),
		{
			alive: 1 + Math.round(hard * 2 + dice.next()),
			credits: 0,
			every: dice.int(10, 16),
			first: dice.int(5, 15),
			together: 1,
			total: 20,
		},
		{ support: "unlimited" }
	);
}

/** The help of a wave: none at first, more the harder it gets. */
export function helperSquads(dice: Dice, place: Place): WaveSpawn[] {
	const share = place.at === 0 ? 0 : 0.15 + hardOf(place) * 0.6;
	return dice.chance(share) ? [helperSquad(dice, place)] : [];
}

/** What big things each wave of a mission brings, for a rhythm in it. */
export function planBig(dice: Dice, places: readonly Place[]): BigKind[] {
	const kinds: BigKind[] = [];
	for (const place of places) {
		kinds.push(bigKind(dice, place, kinds.at(-1)));
	}
	return kinds;
}

const hasTank = (kind: BigKind | undefined) =>
	kind === "tank" || kind === "tankAndGiants";

export function bigKind(dice: Dice, place: Place, before?: BigKind): BigKind {
	const { at, tanks, theme } = place;
	const hard = hardOf(place);
	if (at === 1) {
		return dice.weighted<BigKind>(
			tanks ? ["tankAndGiants", "boss"] : ["boss", "giants"],
			(kind) => (kind === "boss" ? 2 : 3)
		);
	}
	const quiet = before === "none" ? 0.3 : 1 - hard;
	const rolls: [BigKind, number][] = [
		["none", at === 0 ? 1.2 - hard * 1.6 : quiet],
		["giants", at === 0 ? hard * theme.big : theme.big],
		["tank", tanks && at > 0.2 && !hasTank(before) ? 0.9 : 0],
		["tankAndGiants", tanks && at > 0.5 && !hasTank(before) ? hard : 0],
	];
	return dice.weighted(rolls, ([, weight]) => Math.max(0, weight))[0];
}
