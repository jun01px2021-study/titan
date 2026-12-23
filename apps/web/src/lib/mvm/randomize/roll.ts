// Rolls a mission of the Mission Maker (#1660): all of it, one wave or one
// squad. Only the parts asked for change; the others stay as they are. What
// comes out is a mission like any other: it passes the tool's own checks and
// every wave can be won.

import type { Dice } from "@/lib/randomize/dice";

import type { KvNode } from "../keyvalues";
import { hasTankPath, placeSpawn, spotsOf } from "../map-spots";
import { type Mission, newWave, type Wave, type WaveSpawn } from "../mission";
import { numberOf } from "../numbers";
import { withKnownWaits, withSource } from "../presets/pieces";
import { type Level, READY_SOURCE } from "../presets/ready";
import { facesOf } from "../squad";
import {
	about,
	along,
	BALANCE,
	payOf,
	placeOf,
	sharePay,
	toStep,
	wavePay,
	weightOf,
} from "./balance";
import { isRolledName } from "./cast";
import {
	type BigKind,
	bigKind,
	bigSquad,
	bigSquads,
	crowdSquad,
	crowdSquads,
	helperSquad,
	helperSquads,
	namingFor,
	type Place,
	planBig,
} from "./squads";
import { supportEntries } from "./support";
import { type ThemeId, themeOf } from "./themes";

export const ROLL_PARTS = [
	{ id: "robots", name: "Robots" },
	{ id: "giants", name: "Giants and tanks" },
	{ id: "support", name: "Support" },
	{ id: "money", name: "Money and respawn time" },
] as const;
export type PartId = (typeof ROLL_PARTS)[number]["id"];
type SquadKind = Exclude<PartId, "money">;
type Parts = ReadonlySet<PartId>;

export interface RollOptions {
	level: Level;
	theme: ThemeId;
	/** How many waves the whole mission gets. */
	waves: number;
}

/** Which part a squad belongs to. */
export function kindOf(
	{ spawner, support }: Pick<WaveSpawn, "spawner" | "support">,
	templates: readonly KvNode[]
): SquadKind {
	if (support !== "off") {
		return "support";
	}
	const isBig = facesOf(spawner, templates).some(
		({ giant, look }) => giant || look === "tank"
	);
	return isBig ? "giants" : "robots";
}

/**
 * Puts a squad where the map has robots come from. On a map that is not
 * Valve's, that is where the mission's own robots and tanks come from.
 */
function placer({ map, waves }: Mission): (spawn: WaveSpawn) => WaveSpawn {
	if (spotsOf(map) !== spotsOf("")) {
		return (spawn) => placeSpawn(spawn, map);
	}
	const spawns = waves.flatMap((wave) => wave.spawns);
	const robots = spawns.find(
		({ spawner, support, where }) =>
			spawner &&
			spawner.kind !== "tank" &&
			support === "off" &&
			where.length > 0
	);
	const tank = spawns
		.map(({ spawner }) => spawner)
		.find((spawner) => spawner?.kind === "tank");
	return (spawn) => {
		if (spawn.spawner?.kind !== "tank") {
			return { ...spawn, where: robots?.where ?? spawn.where };
		}
		const startNode =
			tank?.kind === "tank" ? tank.startNode : spawn.spawner.startNode;
		return { ...spawn, spawner: { ...spawn.spawner, startNode } };
	};
}

const placeAt = (
	{ map }: Mission,
	{ level, theme }: RollOptions,
	wave: number,
	waves: number
): Place => ({
	at: placeOf(wave, waves),
	level,
	tanks: hasTankPath(map),
	theme: themeOf(theme),
});

interface WaveRoll {
	big: BigKind;
	/** The wave is new: it has no money of its own yet. */
	fresh: boolean;
	mission: Mission;
	parts: Parts;
	/** What it pays when money is rolled. */
	pay: number;
	place: Place;
}

/** Where the money of a wave goes: what helps in the background pays none. */
function paid(
	was: readonly WaveSpawn[],
	main: { kept: WaveSpawn[]; made: WaveSpawn[] },
	{ fresh, mission: { templates }, parts, pay }: WaveRoll
): WaveSpawn[] {
	const { kept, made } = main;
	if (fresh || parts.has("money")) {
		return sharePay([...kept, ...made], pay, templates);
	}
	// The wave goes on paying what it did.
	const support = was.filter((spawn) => kindOf(spawn, templates) === "support");
	const left = Math.max(0, payOf(was) - payOf(kept) - payOf(support));
	return made.length > 0 || left === 0
		? [...kept, ...sharePay(made, left, templates)]
		: sharePay(kept, payOf(kept) + left, templates);
}

/** Which big things to roll for a wave that keeps its small robots. */
function bigFor(
	was: Readonly<Record<SquadKind, WaveSpawn[]>>,
	{ big, parts }: WaveRoll
): BigKind {
	const needed =
		!parts.has("robots") && (was.giants.length > 0 || was.robots.length === 0);
	return big === "none" && needed ? "giants" : big;
}

function rollSquads(dice: Dice, wave: Wave, roll: WaveRoll): Wave {
	const { mission, parts, place } = roll;
	const { templates } = mission;
	const of = (kind: SquadKind) =>
		wave.spawns.filter((spawn) => kindOf(spawn, templates) === kind);
	const was = {
		giants: of("giants"),
		robots: of("robots"),
		support: of("support"),
	};
	const kept = (kind: SquadKind) => (parts.has(kind) ? [] : was[kind]);
	const keptAll = [...kept("robots"), ...kept("giants"), ...kept("support")];
	const naming = namingFor(keptAll.map(({ name }) => name));
	const putAt = placer(mission);

	const giants = parts.has("giants")
		? bigSquads(dice, place, naming, bigFor(was, roll)).map(putAt)
		: [];
	const besideBig = giants.length + kept("giants").length > 0;
	const robots = parts.has("robots")
		? crowdSquads(dice, place, naming, besideBig).map(putAt)
		: [];
	const only = parts.size === 1;
	const helpers = parts.has("support")
		? (only ? [helperSquad(dice, place)] : helperSquads(dice, place)).map(putAt)
		: [];

	const main = paid(
		wave.spawns,
		{
			kept: [...kept("robots"), ...kept("giants")],
			made: [...robots, ...giants],
		},
		roll
	);
	const support = [
		...kept("support").map((spawn) =>
			parts.has("money") ? { ...spawn, totalCurrency: "0" } : spawn
		),
		...helpers,
	];
	const isSmall = (spawn: WaveSpawn) => kindOf(spawn, templates) === "robots";
	const spawns = [
		...main.filter(isSmall),
		...main.filter((spawn) => !isSmall(spawn)),
		...support,
	];
	return { ...wave, spawns: withKnownWaits(spawns, { spawns }) };
}

/** With the files TF2's robots are read from, when squads were rolled. */
function sourced(mission: Mission, parts: Parts): Mission {
	const onlyMoney = parts.size === 1 && parts.has("money");
	return onlyMoney ? mission : withSource(mission, READY_SOURCE, []);
}

/** How many of the waves there are hold something that has to stay. */
function heldWaves({ missions, templates, waves }: Mission, parts: Parts) {
	if (!parts.has("money")) {
		return waves.length;
	}
	const entries = parts.has("support")
		? []
		: missions.map(({ beginAtWave }) => numberOf(beginAtWave) ?? 1);
	const lastSquad = waves.findLastIndex(({ spawns }) =>
		spawns.some((spawn) => !parts.has(kindOf(spawn, templates)))
	);
	return Math.min(waves.length, Math.max(0, lastSquad + 1, ...entries));
}

/** More or fewer waves only when the mission itself is rolled, not one part. */
function waveCount(mission: Mission, parts: Parts, wanted: number): number {
	const now = mission.waves.length;
	return parts.has("robots") && parts.size > 1
		? Math.max(1, wanted, heldWaves(mission, parts))
		: now;
}

const DEFAULT_MAP = "mvm_decoy";

export function rollMission(
	dice: Dice,
	old: Mission,
	parts: Parts,
	options: RollOptions
): Mission {
	const mission = old.map.trim() ? old : { ...old, map: DEFAULT_MAP };
	const { level } = options;
	const count = waveCount(mission, parts, options.waves);
	const places = Array.from({ length: count }, (_, i) =>
		placeAt(mission, options, i, count)
	);
	const pays = wavePay(dice, level, count);
	const bigs = planBig(dice, places);
	const waves = places.map((place, i) => {
		const was = mission.waves[i];
		const roll: WaveRoll = {
			big: bigs[i] ?? "none",
			fresh: !was,
			mission,
			parts,
			pay: pays[i] ?? 0,
			place,
		};
		return rollSquads(dice, was ?? { ...newWave(), spawns: [] }, roll);
	});
	return {
		...sourced(mission, parts),
		...(parts.has("money")
			? {
					respawnWaveTime: String(BALANCE[level].respawn),
					startingCurrency: String(dice.pick(BALANCE[level].start)),
				}
			: {}),
		missions: parts.has("support")
			? supportEntries(dice, level, count, mission.map)
			: mission.missions,
		waves,
	};
}

const withWave = (mission: Mission, next: Wave): Mission => ({
	...mission,
	waves: mission.waves.map((wave) => (wave.id === next.id ? next : wave)),
});

const PAY_STEP = 50;

const payAt = (dice: Dice, { at, level }: Place): number =>
	toStep(about(dice, along(BALANCE[level].credits, at), 0.05), PAY_STEP);

/** One wave, as hard as its place in the mission asks for. */
export function rollWave(
	dice: Dice,
	mission: Mission,
	waveId: string,
	parts: Parts,
	options: RollOptions
): Mission {
	const i = mission.waves.findIndex(({ id }) => id === waveId);
	const wave = mission.waves[i];
	if (!wave) {
		return mission;
	}
	const place = placeAt(mission, options, i, mission.waves.length);
	const next = rollSquads(dice, wave, {
		big: bigKind(dice, place),
		fresh: false,
		mission,
		parts,
		pay: payAt(dice, place),
		place,
	});
	return withWave(sourced(mission, parts), next);
}

/** What the squad becomes: what it is, or the one kind that was asked for. */
function nextKind(is: SquadKind, parts: Parts): SquadKind | null {
	const kinds = (["robots", "giants", "support"] as const).filter((kind) =>
		parts.has(kind)
	);
	if (kinds.includes(is)) {
		return is;
	}
	const [only, ...more] = kinds;
	return only && more.length === 0 ? only : null;
}

const same = (a: string, b: string) =>
	a.trim().toLowerCase() === b.trim().toLowerCase();

/** The other squads, still waiting for the one that changed. */
function followed(
	spawns: readonly WaveSpawn[],
	old: WaveSpawn,
	next: WaveSpawn
): WaveSpawn[] {
	const twin = spawns.some(
		({ id, name }) => id !== old.id && same(name, old.name)
	);
	// Support never ends, so nothing can wait for it.
	const known = next.support === "off" ? next.name : "";
	const moved = (wait: string) =>
		wait.trim() && !twin && same(wait, old.name) ? known : wait;
	return spawns.map((spawn) =>
		spawn.id === old.id
			? next
			: {
					...spawn,
					waitForAllDead: moved(spawn.waitForAllDead),
					waitForAllSpawned: moved(spawn.waitForAllSpawned),
				}
	);
}

function squadFor(
	dice: Dice,
	mission: Mission,
	place: Place,
	{ kind, old, others }: { kind: SquadKind; old: WaveSpawn; others: string[] }
): WaveSpawn {
	const naming = namingFor(others);
	const make = {
		giants: () => bigSquad(dice, place, naming),
		robots: () => crowdSquad(dice, place, naming),
		support: () => helperSquad(dice, place),
	};
	const made = placer(mission)(make[kind]());
	const isTank = ({ spawner }: WaveSpawn) => spawner?.kind === "tank";
	const own = old.name.trim() !== "" && !isRolledName(old.name);
	const staysPut = !(isTank(old) || isTank(made)) && old.where.length > 0;
	const waits =
		kind === "support"
			? {}
			: {
					waitBeforeStarting: old.waitBeforeStarting,
					waitForAllDead: old.waitForAllDead,
					waitForAllSpawned: old.waitForAllSpawned,
				};
	return {
		...made,
		...waits,
		id: old.id,
		name: own ? old.name : made.name,
		totalCurrency: old.totalCurrency,
		where: staysPut ? old.where : made.where,
	};
}

/**
 * One squad: another of its kind, or a squad of the kind that was asked for.
 * It keeps its place, its waits and a name that was typed. Null when it is
 * the only squad to beat and would become support.
 */
export function rollSquad(
	dice: Dice,
	mission: Mission,
	at: { spawnId: string; waveId: string },
	parts: Parts,
	options: RollOptions
): Mission | null {
	const { templates, waves } = mission;
	const i = waves.findIndex(({ id }) => id === at.waveId);
	const wave = waves[i];
	const old = wave?.spawns.find(({ id }) => id === at.spawnId);
	if (!(wave && old)) {
		return null;
	}
	const place = placeAt(mission, options, i, waves.length);
	const kind = nextKind(kindOf(old, templates), parts);
	const others = wave.spawns.filter(({ id }) => id !== old.id);
	const isMain = ({ support }: WaveSpawn) => support === "off";
	if (kind === "support" && isMain(old) && !others.some(isMain)) {
		return null;
	}
	const next = kind
		? squadFor(dice, mission, place, {
				kind,
				old,
				others: others.map(({ name }) => name),
			})
		: old;
	const spawns = followed(wave.spawns, old, next);
	if (parts.has("money")) {
		const main = spawns.filter(isMain);
		const all = main.reduce((sum, one) => sum + weightOf(one, templates), 0);
		const share = isMain(next) ? weightOf(next, templates) / all : 0;
		const pay = String(toStep(payAt(dice, place) * share, 5));
		return withWave(sourced(mission, parts), {
			...wave,
			spawns: spawns.map((one) =>
				one.id === old.id ? { ...one, totalCurrency: pay } : one
			),
		});
	}
	return withWave(sourced(mission, parts), { ...wave, spawns });
}
