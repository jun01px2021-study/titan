// The robots a rolled mission is made of (#1660), all of them TF2's
// own.

import type { Skill, Spawner } from "../mission";
import {
	critPair,
	group,
	heavyAndMedics,
	plain,
	stock,
	uberTrain,
} from "../presets/ready";

export interface Unit {
	/** What one robot of it weighs in a wave: a Soldier is 1. */
	cost: number;
	/** How hard a wave has to be for it, 0 to 1. */
	from: number;
	/** `skill` is for the robots that do not bring their own. */
	make: (skill: Skill) => Spawner;
	/** What its squad is called. */
	name: string;
	/** How many come as one: more than 1 is a squad that stays whole. */
	size: number;
}

const unit = (
	name: string,
	from: number,
	cost: number,
	make: Unit["make"],
	size = 1
): Unit => ({ cost, from, make, name, size });

/** One of TF2's templates. */
const ready = (name: string, from: number, cost: number, template: string) =>
	unit(name, from, cost, () => stock(template));

/** The small robots, on their own or with others. */
export const CROWD = {
	bonkScouts: ready("Bonk Scouts", 0.2, 0.9, "Scout_Bonk"),
	bowmen: ready("Bowmen", 0.1, 1, "Sniper_Huntsman"),
	boxers: ready("Boxers", 0.1, 1.4, "Heavyweapons_Heavyweight_Champ"),
	buffSoldiers: ready("Buff Soldiers", 0.3, 1.4, "Soldier_Buff_Banner"),
	buffSquad: unit(
		"Buff squad",
		0.4,
		1.2,
		(skill) => {
			const soldier = plain("Soldier", { skill });
			return group(
				"Squad",
				stock("Soldier_Extended_Buff_Banner"),
				soldier,
				soldier,
				soldier
			);
		},
		4
	),
	burstDemos: ready("Burst Demomen", 0.45, 1.6, "Demo_Burst"),
	conchSquad: unit(
		"Conch squad",
		0.3,
		1.2,
		(skill) => {
			const soldier = plain("Soldier", { skill });
			return group(
				"Squad",
				stock("Soldier_Extended_Concheror"),
				soldier,
				soldier
			);
		},
		3
	),
	critPyros: ready("Scorch Shot Pyros", 0.35, 1.2, "ScorchShot"),
	demoknights: ready("Demoknights", 0.1, 1.2, "Demoman_Knight"),
	demoMedics: unit(
		"Demomen and Medics",
		0.25,
		1.2,
		(skill) =>
			group("Squad", plain("Demoman", { skill }), stock("Medic_QuickFix")),
		2
	),
	demos: unit("Demomen", 0.1, 1.1, (skill) => plain("Demoman", { skill })),
	fanScouts: ready("Force-A-Nature Scouts", 0.25, 0.9, "Scout_FAN"),
	fastBoxers: ready(
		"Fast boxers",
		0.15,
		1.4,
		"Heavyweapons_Heavyweight_Champ_Fast"
	),
	fists: ready("Steel Gauntlets", 0.15, 1.9, "Heavyweapons_Fist"),
	flarePyros: ready("Flare Pyros", 0, 1, "Pyro_Flaregun"),
	heavies: unit("Heavies", 0.1, 1.8, (skill) =>
		plain("Heavyweapons", { skill })
	),
	heavyMedics: unit(
		"Heavies and Medics",
		0.2,
		1.6,
		(skill) =>
			group("Squad", plain("Heavyweapons", { skill }), stock("Medic_BigHeal")),
		2
	),
	jumpingScouts: ready("Jumping Scouts", 0.3, 0.9, "Scout_Jumping_Sandman"),
	knightMedics: unit(
		"Uber knights",
		0.35,
		1.4,
		() => group("Squad", stock("Demoman_Knight"), stock("Medic")),
		2
	),
	medics: ready("Medics", 0, 1, "Medic_BigHeal"),
	meleeScouts: ready("Batters", 0, 0.6, "Scout_Melee"),
	mittens: ready("Heavy Mittens", 0, 0.5, "Heavyweapons_Gnome"),
	mix: unit("Mixed robots", 0, 1, (skill) =>
		group(
			"RandomChoice",
			plain("Scout", { skill }),
			plain("Soldier", { skill }),
			plain("Pyro", { skill }),
			plain("Demoman", { skill })
		)
	),
	pushers: ready("Gauntlet Pushers", 0.5, 2.2, "Heavy_IronFist_Airblast"),
	pyroMedics: unit(
		"Pyros and Medics",
		0.2,
		1.1,
		(skill) =>
			group("Squad", plain("Pyro", { skill }), stock("Medic_QuickFix")),
		2
	),
	pyros: unit("Pyros", 0, 0.9, (skill) => plain("Pyro", { skill })),
	rocketPushers: ready("Blast Soldiers", 0.45, 1.4, "Soldier_RocketPush"),
	samurai: ready("Samurai Demos", 0.4, 1.8, "Demoman_Samurai"),
	sandmen: ready("Sandman Scouts", 0.1, 0.8, "Scout_Sandman"),
	scouts: unit("Scouts", 0, 0.7, (skill) => plain("Scout", { skill })),
	shotgunHeavies: ready("Shotgun Heavies", 0.15, 1.6, "Heavyweapons_Shotgun"),
	snipers: ready("Snipers", 0, 1, "Sniper"),
	soldierMedics: unit(
		"Soldiers and Medics",
		0.1,
		1.1,
		(skill) =>
			group("Squad", plain("Soldier", { skill }), stock("Medic_QuickFix")),
		2
	),
	soldiers: unit("Soldiers", 0, 1, (skill) => plain("Soldier", { skill })),
	spies: ready("Spies", 0, 1, "Spy"),
} satisfies Record<string, Unit>;

/** The giants, weighed against a Giant Soldier. */
export const GIANTS = {
	armoredScouts: ready(
		"Armored Giant Scouts",
		0.45,
		0.8,
		"Giant_Scout_Baseball_Armored"
	),
	barrage: ready(
		"Giant Barrage Soldiers",
		0.5,
		1.4,
		"Giant_Soldier_SlowBarrage"
	),
	baseballScouts: ready(
		"Giant Sandman Scouts",
		0.2,
		0.5,
		"Giant_Scout_Baseball"
	),
	blackBox: ready(
		"Giant Black Box Soldiers",
		0.4,
		1.2,
		"Giant_Soldier_RocketShotgun"
	),
	boxers: ready("Giant boxers", 0.25, 1.2, "Giant_Boxing_Heavy"),
	buffSoldiers: ready(
		"Giant Buff Soldiers",
		0.4,
		1.2,
		"Giant_Soldier_Extended_Buff_Banner"
	),
	burstDemos: ready("Giant Burst Demomen", 0.5, 1.3, "Giant_Demo_Burst"),
	critSoldiers: ready("Giant crit Soldiers", 0.45, 1.6, "Giant_Soldier_Crit"),
	critTwins: unit("Crit twins", 0.6, 1.6, critPair, 2),
	deflectors: ready(
		"Giant Deflector Heavies",
		0.45,
		1.6,
		"Giant_Heavyweapons_Deflector"
	),
	demos: ready("Giant Demomen", 0.2, 1, "Giant_Demoman"),
	fastScouts: ready("Super Scouts", 0, 0.4, "Giant_Scout_Fast"),
	flarePyros: ready("Giant Flare Pyros", 0.3, 1, "Giant_Pyro_Flare_Spammer"),
	heavies: ready("Giant Heavies", 0.2, 1.4, "Giant_Heavyweapons"),
	heavyMedics: unit("Giant Heavies and Medics", 0.25, 0.8, heavyAndMedics, 3),
	jumpingScouts: ready(
		"Giant Jumping Scouts",
		0.35,
		0.5,
		"Giant_Scout_Jumping_Sandman"
	),
	knights: ready("Giant Demoknights", 0.15, 0.9, "Giant_DemoMan_PrinceTavish"),
	pushers: ready("Giant Airblast Pyros", 0.4, 1, "Giant_Pyro_Pusher"),
	pyros: ready("Giant Pyros", 0.05, 0.9, "Giant_Pyro"),
	rapidSoldiers: ready(
		"Giant Rapid Fire Soldiers",
		0.3,
		1.2,
		"Giant_Soldier_Spammer"
	),
	scouts: ready("Giant Scouts", 0, 0.5, "Giant_Scout"),
	shotgunHeavies: ready(
		"Giant Shotgun Heavies",
		0.35,
		1.4,
		"Giant_Heavyweapons_Shotgun"
	),
	soldiers: ready("Giant Soldiers", 0.05, 1, "Giant_Soldier"),
	uberTrain: unit("Uber train", 0.5, 0.5, uberTrain, 5),
} satisfies Record<string, Unit>;

export const BOSS_NAME = "Boss";
export const TANK_NAME = "Tank";

const UNITS: readonly Unit[] = [
	...Object.values<Unit>(CROWD),
	...Object.values<Unit>(GIANTS),
];
const NUMBERED = / \d+$/;

/** The name of a rolled squad, or one with a number behind it. */
export function isRolledName(name: string): boolean {
	const plainName = name.trim().replace(NUMBERED, "");
	return (
		plainName === BOSS_NAME ||
		plainName === TANK_NAME ||
		UNITS.some((one) => one.name === plainName)
	);
}
