// Ready-made waves to start from (#1618), one of each kind players know.

import { newWave, type Wave, type WaveSpawn } from "../mission";
import {
	bannerGroup,
	critPair,
	heavyAndMedics,
	type Level,
	medicPocket,
	plain,
	type Ready,
	randomMix,
	send,
	sendTanks,
	stock,
	uberTrain,
} from "./ready";

export interface ReadyWave extends Ready {
	/** What makes the wave what it is, in one line. */
	text: string;
	wave: Wave;
}

const wave = (
	id: string,
	title: string,
	level: Level,
	about: { text: string; words: string },
	spawns: WaveSpawn[]
): ReadyWave => ({
	...about,
	id,
	level,
	title,
	wave: { ...newWave(), spawns },
});

/** Robots that keep coming until the wave is won. */
const support = (
	robot: Parameters<typeof send>[0],
	first: number,
	alive: number
): WaveSpawn =>
	send(
		robot,
		{ alive, credits: 0, every: 15, first, together: 1, total: 10 },
		{ support: "unlimited" }
	);

export const READY_WAVES: readonly ReadyWave[] = [
	wave(
		"easy-start",
		"Easy start",
		"normal",
		{
			text: "Scouts, then Soldiers, then Pyros.",
			words: "first simple beginner",
		},
		[
			send(
				plain("Scout"),
				{ alive: 10, credits: 200, every: 5, together: 5, total: 20 },
				{ name: "Scouts" }
			),
			send(
				plain("Soldier"),
				{
					alive: 6,
					credits: 200,
					every: 8,
					first: 10,
					together: 3,
					total: 12,
				},
				{ name: "Soldiers", waitForAllSpawned: "Scouts" }
			),
			send(
				plain("Pyro"),
				{
					alive: 8,
					credits: 200,
					every: 8,
					first: 10,
					together: 4,
					total: 12,
				},
				{ name: "Pyros", waitForAllSpawned: "Soldiers" }
			),
		]
	),
	wave(
		"melee-rush",
		"Melee rush",
		"normal",
		{
			text: "Everyone runs at you with a melee weapon.",
			words: "demoknight fists scout sword close",
		},
		[
			send(
				stock("Scout_Melee"),
				{ alive: 8, credits: 200, every: 6, together: 4, total: 20 },
				{ name: "Batters" }
			),
			send(
				stock("Demoman_Knight"),
				{
					alive: 6,
					credits: 200,
					every: 10,
					first: 15,
					together: 3,
					total: 12,
				},
				{ name: "Knights" }
			),
			send(
				stock("Heavyweapons_Fist"),
				{
					alive: 4,
					credits: 200,
					every: 12,
					first: 5,
					together: 2,
					total: 8,
				},
				{ name: "Steel fists", waitForAllSpawned: "Knights" }
			),
		]
	),
	wave(
		"mixed-robots",
		"Mixed robots",
		"normal",
		{
			text: "A bit of every class, with Medics in the middle.",
			words: "random class medic",
		},
		[
			send(
				randomMix(),
				{ alive: 10, credits: 400, every: 6, together: 2, total: 30 },
				{ name: "Mix" }
			),
			send(
				medicPocket(),
				{
					alive: 6,
					credits: 200,
					every: 12,
					first: 20,
					together: 2,
					total: 12,
				},
				{ name: "Medic pocket" }
			),
			support(stock("Sniper"), 30, 1),
		]
	),
	wave(
		"giant-wave",
		"Giant wave",
		"intermediate",
		{
			text: "Giant after giant, with Scouts around them.",
			words: "giants big scout soldier pyro",
		},
		[
			send(
				stock("Giant_Scout"),
				{ alive: 2, credits: 200, every: 15, together: 1, total: 4 },
				{ name: "Giant Scouts" }
			),
			send(
				stock("Giant_Soldier"),
				{
					alive: 2,
					credits: 250,
					every: 25,
					first: 10,
					together: 1,
					total: 3,
				},
				{ name: "Giant Soldiers", waitForAllSpawned: "Giant Scouts" }
			),
			send(
				stock("Giant_Pyro"),
				{
					alive: 2,
					credits: 250,
					every: 25,
					first: 10,
					together: 1,
					total: 2,
				},
				{ name: "Giant Pyros", waitForAllSpawned: "Giant Soldiers" }
			),
			support(plain("Scout"), 10, 4),
		]
	),
	wave(
		"tank-rush",
		"Tank rush",
		"intermediate",
		{
			text: "Two tanks, one after the other, while robots push.",
			words: "tanks soldier demoman double",
		},
		[
			sendTanks(
				{ health: "18000" },
				{ credits: 200, first: 5 },
				{ name: "First tank" }
			),
			sendTanks(
				{ health: "20000" },
				{ credits: 200, first: 45 },
				{ name: "Second tank", waitForAllSpawned: "First tank" }
			),
			send(
				plain("Soldier"),
				{
					alive: 6,
					credits: 200,
					every: 10,
					first: 10,
					together: 3,
					total: 18,
				},
				{ name: "Soldiers" }
			),
			send(
				plain("Demoman"),
				{
					alive: 6,
					credits: 200,
					every: 10,
					first: 10,
					together: 3,
					total: 15,
				},
				{ name: "Demomen", waitForAllSpawned: "Soldiers" }
			),
		]
	),
	wave(
		"support-heavy",
		"Support heavy",
		"advanced",
		{
			text: "Few robots to kill, but support that never stops.",
			words: "sniper spy endless heavy medic",
		},
		[
			send(
				heavyAndMedics(),
				{
					alive: 3,
					credits: 400,
					every: 30,
					first: 10,
					together: 3,
					total: 9,
				},
				{ name: "Giant Heavies" }
			),
			send(
				bannerGroup(),
				{
					alive: 5,
					credits: 300,
					every: 20,
					first: 25,
					together: 5,
					total: 15,
				},
				{ name: "Buff squad" }
			),
			support(stock("Sniper"), 15, 2),
			support(stock("Spy"), 30, 2),
			support(plain("Scout"), 5, 4),
		]
	),
	wave(
		"uber-trains",
		"Uber trains",
		"advanced",
		{
			text: "Giant Soldiers with a chain of Medics behind them.",
			words: "medic ubercharge heal giant",
		},
		[
			send(
				uberTrain(),
				{
					alive: 5,
					credits: 400,
					every: 30,
					first: 5,
					together: 5,
					total: 15,
				},
				{ name: "Uber train" }
			),
			send(
				medicPocket(),
				{
					alive: 6,
					credits: 200,
					every: 10,
					first: 15,
					together: 2,
					total: 16,
				},
				{ name: "Medic pocket" }
			),
			send(
				plain("Pyro"),
				{ alive: 6, credits: 200, every: 12, together: 3, total: 15 },
				{ name: "Pyros" }
			),
		]
	),
	wave(
		"crit-wave",
		"Crit wave",
		"advanced",
		{
			text: "Everything that shoots at you crits.",
			words: "crits charged soldier demoman giant",
		},
		[
			send(
				plain("Soldier", { attributes: ["AlwaysCrit"] }),
				{ alive: 6, credits: 250, every: 10, together: 3, total: 15 },
				{ name: "Crit Soldiers" }
			),
			send(
				plain("Demoman", { attributes: ["AlwaysCrit"] }),
				{
					alive: 4,
					credits: 250,
					every: 10,
					first: 10,
					together: 2,
					total: 10,
				},
				{ name: "Crit Demomen", waitForAllSpawned: "Crit Soldiers" }
			),
			send(
				critPair(),
				{
					alive: 2,
					credits: 300,
					every: 0,
					first: 10,
					together: 2,
					total: 2,
				},
				{ name: "Crit giants", waitForAllDead: "Crit Soldiers" }
			),
		]
	),
	wave(
		"boss-fight",
		"Boss fight",
		"expert",
		{
			text: "One huge Heavy with a health bar, and help that keeps coming.",
			words: "giant deflector health bar last",
		},
		[
			send(
				plain("Soldier"),
				{ alive: 8, credits: 200, every: 6, together: 4, total: 16 },
				{ name: "Soldiers" }
			),
			send(
				stock("Giant_Heavyweapons_Deflector", {
					attributes: ["UseBossHealthBar"],
					health: "50000",
				}),
				{
					alive: 1,
					credits: 500,
					every: 0,
					first: 10,
					together: 1,
					total: 1,
				},
				{ name: "Boss", waitForAllSpawned: "Soldiers" }
			),
			support(stock("Medic_BigHeal"), 40, 2),
			support(plain("Demoman"), 40, 5),
		]
	),
	wave(
		"final-wave",
		"Final wave",
		"expert",
		{
			text: "A strong tank, Uber trains and crit giants to end on.",
			words: "last tank giant medic soldier hard",
		},
		[
			sendTanks(
				{ health: "35000", skin: "1" },
				{ credits: 300, first: 10 },
				{ name: "Final tank" }
			),
			send(
				uberTrain(),
				{
					alive: 5,
					credits: 300,
					every: 40,
					first: 20,
					together: 5,
					total: 10,
				},
				{ name: "Uber train" }
			),
			send(
				critPair(),
				{
					alive: 2,
					credits: 300,
					every: 30,
					first: 15,
					together: 2,
					total: 4,
				},
				{ name: "Crit giants", waitForAllDead: "Uber train" }
			),
			support(plain("Scout"), 30, 4),
			support(stock("Spy"), 45, 2),
		]
	),
];

export const wavesFor = (hasTankPath: boolean): readonly ReadyWave[] =>
	hasTankPath
		? READY_WAVES
		: READY_WAVES.filter(({ wave: { spawns } }) =>
				spawns.every(({ spawner }) => spawner?.kind !== "tank")
			);
