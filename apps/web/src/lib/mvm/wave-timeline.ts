// When everything in a wave comes (#1618), worked out from the squads' own
// numbers the way the game does it: a squad waits for the squads it names,
// then its first wait runs, then groups come while there is room for them.
// Nobody can know how fast players kill, so that part is a guess, and every
// time that hangs on it is marked as not `sure`.

import type { KvNode } from "./keyvalues";
import type { Spawner, Wave, WaveSpawn } from "./mission";
import { readSpawner } from "./pop-import";
import { faceOf } from "./robots";

/** How long players are taken to need for one robot, in seconds. */
export const ROBOT_SECONDS = 12;
export const GIANT_SECONDS = 30;
/** What a team is taken to do to a tank or a boss, in damage a second. */
export const TEAM_DAMAGE = 250;
/** The robots the game has room for at once. */
export const MOST_ROBOTS = 22;

const DEFAULT_ACTIVE = 999;
const DEFAULT_TANK_HEALTH = 20_000;
/** A wave with nothing to win shows this much of its support. */
const SUPPORT_ONLY_SECONDS = 60;
/** Two hours: past any wave that can be won. */
const LONGEST_WAVE = 7200;
const MOST_GROUPS = 1000;
const MOST_TANKS = 100;

export type Lane = "squad" | "support" | "tank";

interface SpawnGroup {
	/** Seconds from the start of the wave. */
	at: number;
	count: number;
	/** It comes at this second however slow or fast players kill. */
	sure: boolean;
}

interface Wait {
	after: "dead" | "spawned";
	name: string;
}

export interface TimelineRow {
	/** How many come; null when they keep coming. */
	count: number | null;
	/** When the last of them dies, or the wave is over. */
	end: number;
	/** Seconds between what it waits for, or the wave's start, and its start. */
	first: number;
	groups: readonly SpawnGroup[];
	id: string;
	/** Its place among the wave's squads. */
	index: number;
	lane: Lane;
	/** Why it never comes: its numbers, a wait without end, or a won wave. */
	never: "late" | "numbers" | "wait" | null;
	/** The squads it waits for, those the wave has. */
	waits: readonly Wait[];
}

export interface TimelineStep {
	alive: number;
	at: number;
	credits: number;
}

export interface WaveTimeline {
	credits: number;
	/** Won, a wave of only support, or one that cannot be won. */
	ends: "stuck" | "support" | "won";
	length: number;
	/** The most robots alive at once. */
	peak: number;
	/** In the order they come. */
	rows: readonly TimelineRow[];
	steps: readonly TimelineStep[];
}

type Phase = "delay" | "done" | "dying" | "pending" | "spawning" | "stuck";

/** One squad while the wave runs. */
interface Runner {
	alive: number;
	/** Kept coming by `Support 1`. */
	endless: boolean;
	every: number;
	first: number;
	/** How many a group has. */
	group: number;
	groups: SpawnGroup[];
	index: number;
	killed: number;
	/** How long one of them lives. */
	life: number;
	max: number;
	pay: number;
	phase: Phase;
	readyAt: number;
	sent: number;
	spawn: WaveSpawn;
	/** Whether its next group's time hangs on no kill so far. */
	sure: boolean;
	tank: boolean;
	/** How many the game asks room for before it sends a group. */
	together: number;
	total: number;
}

interface Run {
	credits: number;
	deaths: { at: number; squad: Runner }[];
	now: number;
	/** Robots sent so far, dead ones too. */
	sent: number;
	squads: Runner[];
	steps: TimelineStep[];
}

/** The number a text starts with, as the game reads it: "10s" is 10. */
function read(text: string, blank: number): number {
	const value = Number.parseFloat(text);
	return Number.isFinite(value) ? Math.max(0, value) : blank;
}

const childrenOf = (spawner: Spawner | null): Spawner[] =>
	spawner?.kind === "raw" && Array.isArray(spawner.node.value)
		? spawner.node.value.flatMap((node) => readSpawner(node) ?? [])
		: [];

/** How many come each time the game sends the spawner once. */
function sizeOf(spawner: Spawner): number {
	const sizes = childrenOf(spawner).map(sizeOf);
	const isSquad =
		spawner.kind === "raw" && spawner.node.key.toLowerCase() === "squad";
	return isSquad
		? Math.max(
				1,
				sizes.reduce((sum, size) => sum + size, 0)
			)
		: Math.max(1, ...sizes);
}

/** How long the longest living of them is taken to live. */
function lifeOf(spawner: Spawner, templates: readonly KvNode[]): number {
	if (spawner.kind === "tank") {
		return read(spawner.health, DEFAULT_TANK_HEALTH) / TEAM_DAMAGE;
	}
	if (spawner.kind === "bot") {
		return Math.max(
			faceOf(spawner, templates).giant ? GIANT_SECONDS : ROBOT_SECONDS,
			read(spawner.health, 0) / TEAM_DAMAGE
		);
	}
	const lives = childrenOf(spawner).map((child) => lifeOf(child, templates));
	return Math.max(ROBOT_SECONDS, ...lives);
}

function isTank(spawner: Spawner): boolean {
	const children = childrenOf(spawner);
	return (
		spawner.kind === "tank" || (children.length > 0 && children.every(isTank))
	);
}

function runnerOf(
	spawn: WaveSpawn,
	index: number,
	templates: readonly KvNode[]
): Runner {
	const { spawner } = spawn;
	const size = spawner ? sizeOf(spawner) : 1;
	const tank = spawner ? isTank(spawner) : false;
	const together = Math.max(1, Math.round(read(spawn.spawnCount, 1)));
	const total = Math.round(read(spawn.totalCount, 1));
	const max = read(spawn.maxActive, DEFAULT_ACTIVE);
	const group = Math.ceil(together / size) * size;
	const comes =
		spawner !== null &&
		total > 0 &&
		together <= max &&
		Math.min(group, total) <= (tank ? MOST_TANKS : MOST_ROBOTS);
	return {
		alive: 0,
		endless: spawn.support === "unlimited",
		every: read(spawn.waitBetweenSpawns, 0),
		first: read(spawn.waitBeforeStarting, 0),
		group,
		groups: [],
		index,
		killed: 0,
		life: spawner ? lifeOf(spawner, templates) : 0,
		max,
		pay: total > 0 ? read(spawn.totalCurrency, 0) / total : 0,
		phase: comes ? "pending" : "stuck",
		readyAt: 0,
		sent: 0,
		spawn,
		sure: true,
		tank,
		together,
		total,
	};
}

const plain = (name: string) => name.trim().toLowerCase();

/** The squads a wait is for. A name no squad has holds nothing up. */
const named = (squads: readonly Runner[], name: string): Runner[] =>
	plain(name)
		? squads.filter(({ spawn }) => plain(spawn.name) === plain(name))
		: [];

const allSent = ({ phase }: Runner) => phase === "dying" || phase === "done";
const allDead = ({ phase }: Runner) => phase === "done";

function endWait(squad: Runner, { now, squads }: Run): boolean {
	const spawned = named(squads, squad.spawn.waitForAllSpawned);
	const dead = named(squads, squad.spawn.waitForAllDead);
	if (!(spawned.every(allSent) && dead.every(allDead))) {
		return false;
	}
	squad.phase = "delay";
	squad.readyAt = now + squad.first;
	squad.sure = dead.length === 0 && spawned.every(({ sure }) => sure);
	return true;
}

const robotsAlive = ({ squads }: Run): number =>
	squads.reduce((sum, { alive, tank }) => sum + (tank ? 0 : alive), 0);

function hasRoom(squad: Runner, size: number, run: Run): boolean {
	return (
		squad.alive + squad.together <= squad.max &&
		!(squad.spawn.afterDeath && squad.alive > 0) &&
		squad.groups.length < MOST_GROUPS &&
		(squad.tank || robotsAlive(run) + size <= MOST_ROBOTS)
	);
}

/** Whether a group would come now with nobody killed so far. */
function needsNoKill(squad: Runner, size: number, run: Run): boolean {
	const first = squad.sent === 0;
	return (
		squad.sure &&
		squad.sent + squad.together <= squad.max &&
		(first || !squad.spawn.afterDeath) &&
		(squad.tank || run.sent + size <= MOST_ROBOTS)
	);
}

function sendGroup(squad: Runner, run: Run): boolean {
	const left = squad.endless ? squad.group : squad.total - squad.sent;
	if (left <= 0) {
		squad.phase = "dying";
		return true;
	}
	const size = Math.min(squad.group, left);
	if (run.now < squad.readyAt || !hasRoom(squad, size, run)) {
		return false;
	}
	squad.sure = needsNoKill(squad, size, run);
	squad.groups.push({ at: run.now, count: size, sure: squad.sure });
	for (let place = 0; place < size; place += 1) {
		// One after the other, the middle one after a whole life.
		const at = run.now + squad.life * (0.5 + (place + 0.5) / size);
		run.deaths.push({ at, squad });
	}
	squad.alive += size;
	squad.sent += size;
	run.sent += squad.tank ? 0 : size;
	squad.readyAt = run.now + (squad.spawn.afterDeath ? 0 : squad.every);
	return true;
}

/** Moves a squad on when it can; false when it has to wait. */
const MOVES: Readonly<Record<Phase, (squad: Runner, run: Run) => boolean>> = {
	delay: (squad, { now }) => {
		if (now < squad.readyAt) {
			return false;
		}
		squad.phase = "spawning";
		return true;
	},
	done: () => false,
	dying: (squad) => {
		if (squad.alive > 0) {
			return false;
		}
		squad.phase = "done";
		return true;
	},
	pending: endWait,
	spawning: sendGroup,
	stuck: () => false,
};

/** Everything that happens in this very second, and what stands after it. */
function settle(run: Run) {
	let moved = true;
	while (moved) {
		moved = false;
		for (const squad of run.squads) {
			moved = MOVES[squad.phase](squad, run) || moved;
		}
	}
	run.steps.push({
		alive: robotsAlive(run),
		at: run.now,
		credits: run.credits,
	});
}

function takeDeaths(run: Run) {
	const due = run.deaths.filter(({ at }) => at <= run.now);
	run.deaths = run.deaths.filter(({ at }) => at > run.now);
	for (const { squad } of due) {
		squad.alive -= 1;
		squad.killed += 1;
		// Support that never stops pays out its credits once.
		run.credits += squad.killed <= squad.total ? squad.pay : 0;
		if (squad.alive === 0 && squad.spawn.afterDeath) {
			squad.readyAt = run.now + squad.every;
		}
	}
}

function nextTime({ deaths, now, squads }: Run): number {
	const starts = squads.flatMap(({ phase, readyAt }) =>
		(phase === "delay" || phase === "spawning") && readyAt > now
			? [readyAt]
			: []
	);
	return Math.min(...starts, ...deaths.map(({ at }) => at));
}

const isMain = ({ spawn }: Runner) => spawn.support === "off";
const BUSY: ReadonlySet<Phase> = new Set(["delay", "dying", "spawning"]);

function isOver({ now, squads }: Run): boolean {
	const main = squads.filter(isMain);
	if (main.length === 0) {
		return now >= SUPPORT_ONLY_SECONDS;
	}
	return (
		main.every(allDead) ||
		!squads.some(({ endless, phase }) => !endless && BUSY.has(phase))
	);
}

function laneOf({ spawn, tank }: Runner): Lane {
	if (tank) {
		return "tank";
	}
	return spawn.support === "off" ? "squad" : "support";
}

function whyNever(
	{ groups, phase }: Runner,
	ends: WaveTimeline["ends"]
): TimelineRow["never"] {
	if (groups.length > 0) {
		return null;
	}
	if (phase === "stuck") {
		return "numbers";
	}
	return phase === "pending" && ends !== "won" ? "wait" : "late";
}

function rowOf(
	squad: Runner,
	run: Run,
	ends: WaveTimeline["ends"]
): TimelineRow {
	const { endless, first, groups, index, life, spawn, total } = squad;
	const { waitForAllDead, waitForAllSpawned } = spawn;
	const last = groups.at(-1);
	const lastDeath = last ? last.at + life * (1.5 - 0.5 / last.count) : run.now;
	const waits: Wait[] = [];
	if (named(run.squads, waitForAllSpawned).length > 0) {
		waits.push({ after: "spawned", name: waitForAllSpawned.trim() });
	}
	if (named(run.squads, waitForAllDead).length > 0) {
		waits.push({ after: "dead", name: waitForAllDead.trim() });
	}
	return {
		count: endless ? null : total,
		end: Math.min(run.now, lastDeath),
		first,
		groups,
		id: spawn.id,
		index,
		lane: laneOf(squad),
		never: whyNever(squad, ends),
		waits,
	};
}

const startOf = ({ groups }: TimelineRow) =>
	groups[0]?.at ?? Number.POSITIVE_INFINITY;

const byStart = (a: TimelineRow, b: TimelineRow) =>
	startOf(a) === startOf(b) ? a.index - b.index : startOf(a) - startOf(b);

function endOf(squads: readonly Runner[]): WaveTimeline["ends"] {
	const main = squads.filter(isMain);
	if (main.length === 0) {
		return "support";
	}
	return main.every(allDead) ? "won" : "stuck";
}

/** The wave from its start until its last robot and tank are dead. */
export function waveTimeline(
	{ spawns }: Pick<Wave, "spawns">,
	templates: readonly KvNode[] = []
): WaveTimeline {
	const run: Run = {
		credits: 0,
		deaths: [],
		now: 0,
		sent: 0,
		squads: spawns.map((spawn, index) => runnerOf(spawn, index, templates)),
		steps: [],
	};
	settle(run);
	while (!isOver(run)) {
		const next = nextTime(run);
		if (next > LONGEST_WAVE) {
			break;
		}
		run.now = next;
		takeDeaths(run);
		settle(run);
	}
	const ends = endOf(run.squads);
	return {
		// A robot's share is a part of a credit: the sum is whole again.
		credits: Math.round(run.credits),
		ends,
		length: run.now,
		peak: Math.max(...run.steps.map(({ alive }) => alive)),
		rows: run.squads.map((squad) => rowOf(squad, run, ends)).sort(byStart),
		steps: run.steps,
	};
}

const MINUTE = 60;

/** Seconds as a clock: 80 is "1:20". */
export function clock(seconds: number): string {
	const whole = Math.round(seconds);
	const rest = String(whole % MINUTE).padStart(2, "0");
	return `${Math.floor(whole / MINUTE)}:${rest}`;
}

const TICKS = [5, 10, 15, 30, 60, 120, 300, 600] as const;
const MOST_TICKS = 5;
/** A label this close to the end would hang over it. */
const LAST_TICK = 0.95;

/** The seconds to write along the timeline: a few round ones. */
export function ticksOf(length: number): number[] {
	const step = TICKS.find((size) => length / size <= MOST_TICKS) ?? 600;
	const count = Math.floor((length * LAST_TICK) / step);
	return Array.from({ length: count + 1 }, (_, place) => place * step);
}
