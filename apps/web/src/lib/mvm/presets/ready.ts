// What ready-made robots, squads, tanks and waves (#1618) are made with: TF2's
// own templates and keys only, so they work on every server. The lists are in
// ./ready-parts and ./ready-waves.

import {
	type Bot,
	type BotClass,
	newTank,
	newWaveSpawn,
	type Spawner,
	STOCK_BASES,
	type Tank,
	type WaveSpawn,
} from "../mission";
import { classBot, templateBot } from "../robot-picks";
import { addMember, type GroupKind, groupOf } from "../squad";
import { DIFFICULTIES, DIFFICULTY_NAMES, type Difficulty } from "./catalog";
import type { PieceSource } from "./pieces";

export type Level = Exclude<Difficulty, "haunted">;
export const LEVELS: readonly Level[] = DIFFICULTIES.filter(
	(value): value is Level => value !== "haunted"
);

/** What every ready-made thing is found by. */
export interface Ready {
	id: string;
	level: Level;
	title: string;
	/** Other words a search finds it by. */
	words: string;
}

/** The files the templates below are read from. */
export const READY_SOURCE: PieceSource = {
	bases: [...STOCK_BASES],
	templates: [],
};

export const stock = (name: string, patch: Partial<Bot> = {}): Bot => ({
	...templateBot(`T_TFBot_${name}`),
	...patch,
});

export const plain = (botClass: BotClass, patch: Partial<Bot> = {}): Bot => ({
	...classBot(botClass),
	...patch,
});

export function group(
	kind: GroupKind,
	first: Bot,
	...rest: readonly Bot[]
): Spawner {
	return rest.reduce(addMember, groupOf(first, kind));
}

const times = (count: number, robot: Bot): Bot[] =>
	Array.from({ length: count }, () => robot);

/** How many come, how many at once, how many alive, and what it all pays. */
export interface Numbers {
	alive: number;
	credits: number;
	/** Seconds between groups. */
	every: number;
	/** Seconds before the first group. */
	first?: number;
	together: number;
	total: number;
}

export const send = (
	spawner: Spawner,
	{ alive, credits, every, first = 0, together, total }: Numbers,
	patch: Partial<WaveSpawn> = {}
): WaveSpawn => ({
	...newWaveSpawn(),
	maxActive: String(alive),
	spawnCount: String(together),
	spawner,
	totalCount: String(total),
	totalCurrency: String(credits),
	waitBeforeStarting: String(first),
	waitBetweenSpawns: String(every),
	...patch,
});

/** Tanks come one by one, and on their own path. */
export const sendTanks = (
	tank: Partial<Tank>,
	numbers: Pick<Numbers, "credits"> & Partial<Numbers>,
	patch: Partial<WaveSpawn> = {}
): WaveSpawn =>
	send(
		{ ...newTank(), ...tank },
		{ alive: 1, every: 0, together: 1, total: 1, ...numbers },
		{ where: [], ...patch }
	);

export const randomMix = () =>
	group(
		"RandomChoice",
		plain("Scout"),
		plain("Soldier"),
		plain("Pyro"),
		plain("Demoman")
	);
export const medicPocket = () =>
	group("Squad", plain("Soldier"), stock("Medic_QuickFix"));
export const uberTrain = () =>
	group("Squad", stock("Giant_Soldier"), ...times(4, stock("Medic")));
export const heavyAndMedics = () =>
	group(
		"Squad",
		stock("Giant_Heavyweapons"),
		...times(2, stock("Medic_BigHeal"))
	);
export const critPair = () =>
	group("Squad", stock("Giant_Soldier_Crit"), stock("Giant_Soldier_Crit"));
export const bannerGroup = () =>
	group(
		"Squad",
		stock("Soldier_Extended_Buff_Banner"),
		...times(4, plain("Soldier"))
	);

export interface ReadyQuery {
	level: Level | "all";
	search: string;
}

/** The ready-made things that match, in their own order. */
export function findReady<T extends Ready>(
	list: readonly T[],
	{ level, search }: ReadyQuery
): T[] {
	const wanted = search.toLowerCase().split(" ").filter(Boolean);
	return list.filter((entry) => {
		const text =
			`${entry.title} ${entry.words} ${DIFFICULTY_NAMES[entry.level]}`.toLowerCase();
		return (
			(level === "all" || entry.level === level) &&
			wanted.every((word) => text.includes(word))
		);
	});
}
