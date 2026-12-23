// Ready-made squads, robots and tanks to add to a wave in one tap (#1618).

import type { WaveSpawn } from "../mission";
import {
	bannerGroup,
	critPair,
	group,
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

export const PART_KINDS = ["squad", "robot", "tank"] as const;
export type PartKind = (typeof PART_KINDS)[number];
export const PART_NAMES: Readonly<Record<PartKind, string>> = {
	robot: "Robots",
	squad: "Squads",
	tank: "Tanks",
};

export interface ReadyPart extends Ready {
	kind: PartKind;
	spawn: WaveSpawn;
}

const robot = (
	id: string,
	title: string,
	level: Level,
	words: string,
	spawn: WaveSpawn
): ReadyPart => ({ id, kind: "robot", level, spawn, title, words });

const tank = (
	id: string,
	title: string,
	level: Level,
	words: string,
	spawn: WaveSpawn
): ReadyPart => ({ id, kind: "tank", level, spawn, title, words });

/** A squad carries its title, so others can wait for it by that name. */
const squad = (
	id: string,
	title: string,
	level: Level,
	words: string,
	spawn: WaveSpawn
): ReadyPart => ({
	id,
	kind: "squad",
	level,
	spawn: { ...spawn, name: title },
	title,
	words,
});

const SQUADS: readonly ReadyPart[] = [
	squad(
		"random-mix",
		"Random mix",
		"normal",
		"scout soldier pyro demoman chance",
		send(randomMix(), {
			alive: 12,
			credits: 200,
			every: 6,
			together: 4,
			total: 24,
		})
	),
	squad(
		"medic-pocket",
		"Medic pocket",
		"normal",
		"soldier heal pair quick-fix",
		send(medicPocket(), {
			alive: 6,
			credits: 150,
			every: 8,
			together: 2,
			total: 12,
		})
	),
	squad(
		"steel-wall",
		"Steel wall",
		"intermediate",
		"heavy fists gauntlet melee medic tough",
		send(
			group(
				"Squad",
				stock("Heavyweapons_Fist"),
				stock("Heavyweapons_Fist"),
				stock("Medic_QuickFix")
			),
			{ alive: 9, credits: 200, every: 12, together: 3, total: 12 }
		)
	),
	squad(
		"knights-and-archers",
		"Knights and archers",
		"intermediate",
		"demoman demoknight sniper huntsman bow sword",
		send(
			group(
				"Squad",
				stock("Demoman_Knight"),
				stock("Demoman_Knight"),
				stock("Sniper_Huntsman")
			),
			{ alive: 9, credits: 200, every: 10, together: 3, total: 15 }
		)
	),
	squad(
		"buff-squad",
		"Buff squad",
		"intermediate",
		"soldier banner boost",
		send(bannerGroup(), {
			alive: 10,
			credits: 200,
			every: 20,
			together: 5,
			total: 15,
		})
	),
	squad(
		"giant-heavy-medics",
		"Giant Heavy and Medics",
		"advanced",
		"heavy heal big quick-fix",
		send(heavyAndMedics(), {
			alive: 6,
			credits: 250,
			every: 40,
			together: 3,
			total: 6,
		})
	),
	squad(
		"uber-train",
		"Uber train",
		"advanced",
		"giant soldier medic ubercharge chain",
		send(uberTrain(), {
			alive: 5,
			credits: 250,
			every: 30,
			together: 5,
			total: 10,
		})
	),
	squad(
		"crit-giants",
		"Crit giants",
		"expert",
		"giant soldier charged always crits pair",
		send(critPair(), {
			alive: 4,
			credits: 300,
			every: 40,
			together: 2,
			total: 4,
		})
	),
	squad(
		"giant-medic-escort",
		"Giants with a Giant Medic",
		"expert",
		"giant heavy deflector heal",
		send(
			group(
				"Squad",
				stock("Giant_Heavyweapons_Deflector"),
				stock("Giant_Medic")
			),
			{ alive: 2, credits: 300, every: 30, together: 2, total: 4 }
		)
	),
];

const ROBOTS: readonly ReadyPart[] = [
	robot(
		"scouts",
		"Scouts",
		"normal",
		"fast rush",
		send(plain("Scout"), {
			alive: 10,
			credits: 100,
			every: 5,
			together: 5,
			total: 20,
		})
	),
	robot(
		"soldiers",
		"Soldiers",
		"normal",
		"rocket",
		send(plain("Soldier"), {
			alive: 8,
			credits: 150,
			every: 8,
			together: 4,
			total: 16,
		})
	),
	robot(
		"pyros",
		"Pyros",
		"normal",
		"fire flame",
		send(plain("Pyro"), {
			alive: 8,
			credits: 150,
			every: 8,
			together: 4,
			total: 16,
		})
	),
	robot(
		"demoknights",
		"Demoknights",
		"normal",
		"demoman sword shield melee",
		send(stock("Demoman_Knight"), {
			alive: 8,
			credits: 150,
			every: 8,
			together: 4,
			total: 12,
		})
	),
	robot(
		"snipers",
		"Snipers all wave long",
		"intermediate",
		"support endless",
		send(
			stock("Sniper"),
			{ alive: 2, credits: 0, every: 20, first: 15, together: 1, total: 10 },
			{ support: "unlimited" }
		)
	),
	robot(
		"spies",
		"Spies all wave long",
		"intermediate",
		"support endless backstab",
		send(
			stock("Spy"),
			{ alive: 2, credits: 0, every: 25, first: 20, together: 2, total: 10 },
			{ support: "unlimited" }
		)
	),
	robot(
		"giant-scouts",
		"Giant Scouts",
		"intermediate",
		"fast super",
		send(stock("Giant_Scout"), {
			alive: 2,
			credits: 150,
			every: 15,
			together: 1,
			total: 4,
		})
	),
	robot(
		"giant-soldier",
		"Giant Soldier",
		"intermediate",
		"rocket one",
		send(stock("Giant_Soldier"), {
			alive: 1,
			credits: 100,
			every: 0,
			together: 1,
			total: 1,
		})
	),
	robot(
		"giant-pyro",
		"Giant Pyro",
		"intermediate",
		"fire flame one",
		send(stock("Giant_Pyro"), {
			alive: 1,
			credits: 100,
			every: 0,
			together: 1,
			total: 1,
		})
	),
	robot(
		"giant-demoman",
		"Giant Demoman",
		"advanced",
		"pipes grenade rapid one",
		send(stock("Giant_Demo_RapidFire"), {
			alive: 1,
			credits: 100,
			every: 0,
			together: 1,
			total: 1,
		})
	),
	robot(
		"crit-soldiers",
		"Crit Soldiers",
		"advanced",
		"rocket charged always crits",
		send(plain("Soldier", { attributes: ["AlwaysCrit"] }), {
			alive: 6,
			credits: 200,
			every: 10,
			together: 3,
			total: 12,
		})
	),
	robot(
		"boss-heavy",
		"Boss Heavy",
		"expert",
		"giant health bar final deflector",
		send(
			stock("Giant_Heavyweapons_Deflector", {
				attributes: ["UseBossHealthBar"],
				health: "40000",
			}),
			{ alive: 1, credits: 300, every: 0, together: 1, total: 1 }
		)
	),
];

const TANKS: readonly ReadyPart[] = [
	tank(
		"light-tank",
		"Light tank",
		"normal",
		"weak easy first",
		sendTanks({ health: "12000" }, { credits: 150 })
	),
	tank(
		"tank",
		"Tank",
		"intermediate",
		"usual",
		sendTanks({}, { credits: 200 })
	),
	tank(
		"fast-tank",
		"Fast tank",
		"advanced",
		"quick speed",
		sendTanks({ health: "15000", speed: "110" }, { credits: 200 })
	),
	tank(
		"two-tanks",
		"Two tanks",
		"advanced",
		"pair double",
		sendTanks(
			{ health: "20000" },
			{ alive: 2, credits: 300, every: 45, total: 2 }
		)
	),
	tank(
		"final-tank",
		"Final wave tank",
		"expert",
		"heavy strong black last boss",
		sendTanks({ health: "40000", skin: "1" }, { credits: 300 })
	),
];

export const READY_PARTS: readonly ReadyPart[] = [
	...SQUADS,
	...ROBOTS,
	...TANKS,
];
