// Item and character attributes robots are often given (#919), with what a
// value means. The attribute picker lists these; any other attribute of the
// item schema can still be named in full.

/** A name as the item schema writes it, and what its value means. */
type AttributeName = readonly [name: string, means: string];

export const ATTRIBUTE_NAMES: readonly AttributeName[] = [
	["damage bonus", "Damage dealt ×, 1.5 is +50%"],
	["damage penalty", "Damage dealt ×, 0.5 is −50%"],
	["fire rate bonus", "Time between shots ×, 0.5 fires twice as fast"],
	["fire rate penalty", "Time between shots ×, 2 fires half as fast"],
	["faster reload rate", "Reload time ×, lower reloads faster"],
	["clip size bonus", "Clip size ×"],
	["clip size upgrade atomic", "Shots added to the clip"],
	["maxammo primary increased", "Primary ammo ×"],
	["maxammo secondary increased", "Secondary ammo ×"],
	["ammo regen", "Share of ammo refilled every 5 seconds"],
	["bullets per shot bonus", "Bullets per shot ×"],
	["projectile spread angle penalty", "Extra spread, in degrees"],
	["Projectile speed increased", "Projectile speed ×"],
	["Blast radius increased", "Explosion radius ×"],
	["rocket specialist", "Rocket Specialist level, 1 to 4"],
	["projectile penetration", "1: shots go through enemies"],
	["attack projectiles", "Shoots down rockets and pipes, level 1 or 2"],
	["Set DamageType Ignite", "1: hits set enemies on fire"],
	["bleeding duration", "Seconds a hit makes enemies bleed"],
	["slow enemy on hit", "1: hits slow the enemy"],
	["dmg bonus vs buildings", "Damage to buildings ×"],
	["dmg penalty vs players", "Damage to players ×"],
	["heal on kill", "Health gained per kill"],
	["crit mod disabled", "0: no random crits"],
	["move speed bonus", "Move speed ×, 0.5 is half speed"],
	["increased jump height", "Jump height ×"],
	["cancel falling damage", "1: no fall damage"],
	["max health additive bonus", "Health added"],
	["health regen", "Health regained per second"],
	["dmg taken from bullets reduced", "Bullet damage taken ×"],
	["dmg taken from blast reduced", "Explosion damage taken ×"],
	["dmg taken from fire reduced", "Fire damage taken ×"],
	["dmg taken from crit reduced", "Crit damage taken ×"],
	["damage force reduction", "Knockback taken ×, 0 is none"],
	["airblast vulnerability multiplier", "Airblast push taken ×"],
	["airblast vertical vulnerability multiplier", "Airblast lift taken ×"],
	["heal rate bonus", "Medi Gun heal rate ×"],
	["ubercharge rate bonus", "ÜberCharge build rate ×"],
	["uber duration bonus", "Seconds added to an ÜberCharge"],
	["increase buff duration", "Banner duration ×"],
	["SRifle Charge rate increased", "Sniper Rifle charge rate ×"],
	["head scale", "Head size ×"],
	["voice pitch scale", "Voice pitch ×"],
	["override footstep sound set", "Giant footsteps, a number per class"],
	["cannot pick up intelligence", "1: never carries the bomb"],
	["not solid to players", "1: players walk through it"],
	["mod see enemy health", "1: sees enemy health"],
	["killstreak tier", "Killstreak sheen, 1 to 3"],
	["attach particle effect", "Unusual effect id"],
	["set item tint RGB", "Paint colour as a decimal number"],
];

/** The control a value is set with, and the value a new row starts at. */
type AttributeInput =
	| { kind: "number"; max?: number; min: number; start: number; step: number }
	| { kind: "switch"; off: string; on: string }
	| { kind: "times"; max: number; min: number; start: number; step: number };

const LEVELS = /(\d) (?:to|or) (\d)$/;
const SWITCH = /^([01]): /;
const BY_NAME = new Map(
	ATTRIBUTE_NAMES.map(([name, means]) => [name.toLowerCase(), means])
);

/** What a value of this attribute means, when it is one of the listed ones. */
export const attributeMeans = (name: string): string | null =>
	BY_NAME.get(name.trim().toLowerCase()) ?? null;

/** Whether an attribute is a multiplier, a switch or a plain number. */
export function attributeInput(name: string): AttributeInput {
	const means = attributeMeans(name) ?? "";
	const on = SWITCH.exec(means)?.[1];
	if (on) {
		return { kind: "switch", off: on === "1" ? "0" : "1", on };
	}
	if (means.includes("×")) {
		return { kind: "times", max: 4, min: 0, start: 1, step: 0.05 };
	}
	if (means.startsWith("Share")) {
		return { kind: "number", max: 1, min: 0, start: 0.1, step: 0.05 };
	}
	const levels = LEVELS.exec(means);
	if (levels) {
		const min = Number(levels[1]);
		return { kind: "number", max: Number(levels[2]), min, start: min, step: 1 };
	}
	return { kind: "number", min: -10_000, start: 1, step: 1 };
}

/** The value a picked attribute starts with. */
export function attributeStart(name: string): string {
	const input = attributeInput(name);
	return input.kind === "switch" ? input.on : String(input.start);
}
