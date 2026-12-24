// What a person reads for a clip. The extracted lists name a weapon's
// animation set as the game files do ("Stand, item1", "Run, melee_allclass",
// "Taunt 02"); players know the weapon and the taunt instead.

import type { TfClass } from "./positions";

/** Sets named the same way for every class that has them. */
const SETS: Readonly<Record<string, string>> = {
	building: "toolbox",
	melee_allclass: "all-class melee",
	pda: "PDA",
};

/** A class's own sets, by a weapon they are made for (the item ids are in
 * clip-weapons.ts of @hype/tf-stage). */
const CLASS_SETS: Partial<Record<TfClass, Readonly<Record<string, string>>>> = {
	demoman: { item1: "Eyelander" },
	engineer: { item1: "Wrangler", item2: "Gunslinger" },
	heavy: { item1: "Sandvich" },
	pyro: { item1: "Flare Gun" },
	scout: { item1: "Bonk! Atomic Punch", item2: "Force-a-Nature" },
	sniper: { item1: "Jarate", item2: "Huntsman" },
	soldier: { secondary2: "Righteous Bison" },
	spy: { item1: "Sharp Dresser", pda: "Disguise Kit" },
};

/** Taunts the lists only number or don't write as the game does. */
const TAUNTS: Readonly<Record<string, string>> = {
	box_trot: "Box Trot",
	crypt_creeper: "Crypt Creeper",
	tailored_terminal: "Tailored Terminal",
	taunt06: "Thriller",
	taunt07: "Thriller",
	tuefort_tango: "Tuefort Tango",
};
const CLASS_TAUNTS: Partial<Record<TfClass, Readonly<Record<string, string>>>> =
	{
		scout: {
			taunt02: "Pistol taunt",
			taunt03: "Bat taunt",
			taunt05: "Home Run",
		},
		sniper: { taunt02: "SMG taunt" },
	};

/** "Run, item1": the move, then its weapon set. */
const SET_TITLE = /^(.+), ([a-z]+[a-z0-9_]*)$/;

export function clipTitle(
	cls: string,
	info: { name: string; title: string }
): string {
	const taunt = CLASS_TAUNTS[cls as TfClass]?.[info.name] ?? TAUNTS[info.name];
	if (taunt) {
		return taunt;
	}
	const [, move, set] = SET_TITLE.exec(info.title) ?? [];
	const weapon = set && (CLASS_SETS[cls as TfClass]?.[set] ?? SETS[set]);
	return weapon ? `${move}, ${weapon}` : info.title;
}
