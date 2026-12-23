// The stock TFBot `Attributes` flags in plain words (#1303). The .pop file
// gets the flag itself.

import type { BOT_ATTRIBUTES } from "./mission";

type BotFlag = (typeof BOT_ATTRIBUTES)[number];

interface FlagInfo {
	flag: BotFlag;
	/** The family its icon and colour come from (options/look.tsx). */
	group: string;
	hint?: string;
	label: string;
}

interface FlagGroup {
	/** Behind Advanced, not among the first settings. */
	advanced: boolean;
	flags: readonly FlagInfo[];
	/** The family of its title's icon. */
	group: string;
	title: string;
}

export const FLAG_GROUPS: readonly FlagGroup[] = [
	{
		advanced: false,
		flags: [
			{
				flag: "MiniBoss",
				group: "giant",
				hint: "Counts as a giant. Size and health are set apart.",
				label: "Giant",
			},
			{
				flag: "UseBossHealthBar",
				group: "boss",
				hint: "Its health shows in a bar at the top of the screen.",
				label: "Boss health bar",
			},
			{
				flag: "AlwaysCrit",
				group: "crit",
				hint: "Every shot is a crit.",
				label: "Always crits",
			},
			{
				flag: "SpawnWithFullCharge",
				group: "uber",
				hint: "ÜberCharge or banner ready.",
				label: "Starts charged",
			},
		],
		group: "boss",
		title: "Power",
	},
	{
		advanced: false,
		flags: [
			{
				flag: "BulletImmune",
				group: "bullet",
				hint: "Bullets do nothing.",
				label: "Bullets",
			},
			{
				flag: "BlastImmune",
				group: "blast",
				hint: "Rockets, grenades and stickies do nothing.",
				label: "Explosions",
			},
			{
				flag: "FireImmune",
				group: "fire",
				hint: "Fire and burning do nothing.",
				label: "Fire",
			},
		],
		group: "resist",
		title: "Takes no damage from",
	},
	{
		advanced: true,
		flags: [
			{
				flag: "Aggressive",
				group: "players",
				hint: "Fights players before it takes the bomb on.",
				label: "Goes for players first",
			},
			{
				flag: "IgnoreFlag",
				group: "bomb",
				hint: "Never picks up the bomb.",
				label: "Leaves the bomb alone",
			},
			{
				flag: "IgnoreEnemies",
				group: "cloak",
				hint: "Walks past players without fighting.",
				label: "Ignores players",
			},
			{
				flag: "DisableDodge",
				group: "movement",
				hint: "Does not step aside from shots.",
				label: "Does not dodge",
			},
			{
				flag: "AutoJump",
				group: "jump",
				hint: "Jumps all the time, such as Scouts and rocket jumpers.",
				label: "Keeps jumping",
			},
			{
				flag: "AirChargeOnly",
				group: "charge",
				hint: "A Demoknight that charges only while it is in the air.",
				label: "Charges only in the air",
			},
			{
				flag: "Parachute",
				group: "parachute",
				hint: "Opens its parachute when it falls.",
				label: "Uses its parachute",
			},
		],
		group: "movement",
		title: "Moves",
	},
	{
		advanced: true,
		flags: [
			{
				flag: "AlwaysFireWeapon",
				group: "firerate",
				hint: "Keeps the trigger held, also with nobody in sight.",
				label: "Never stops shooting",
			},
			{
				flag: "HoldFireUntilFullReload",
				group: "reload",
				hint: "Waits until its weapon is full, then fires all of it.",
				label: "Reloads fully first",
			},
			{
				flag: "SuppressFire",
				group: "lose",
				hint: "Never fires its weapon.",
				label: "Never shoots",
			},
			{
				flag: "ProjectileShield",
				group: "resist",
				hint: "A Medic with the shield that stops shots.",
				label: "Medic shield",
			},
			{
				flag: "VaccinatorBullets",
				group: "bullet",
				hint: "Its Vaccinator is set to bullets.",
				label: "Vaccinator: bullets",
			},
			{
				flag: "VaccinatorBlast",
				group: "blast",
				hint: "Its Vaccinator is set to explosions.",
				label: "Vaccinator: explosions",
			},
			{
				flag: "VaccinatorFire",
				group: "fire",
				hint: "Its Vaccinator is set to fire.",
				label: "Vaccinator: fire",
			},
		],
		group: "fight",
		title: "Fights",
	},
	{
		advanced: true,
		flags: [
			{
				flag: "TeleportToHint",
				group: "teleport",
				hint: "Appears at one of the map's Engineer spots.",
				label: "Engineer teleports in",
			},
			{
				flag: "RetainBuildings",
				group: "sentry",
				hint: "Its sentry and teleporter keep working.",
				label: "Buildings stay when it dies",
			},
			{
				flag: "RemoveOnDeath",
				group: "death",
				hint: "Leaves the server when it dies.",
				label: "Removed when it dies",
			},
			{
				flag: "BecomeSpectatorOnDeath",
				group: "senses",
				hint: "Goes to the spectators when it dies.",
				label: "Spectates when it dies",
			},
		],
		group: "spawn",
		title: "Comes and goes",
	},
];
