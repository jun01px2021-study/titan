// The stock TFBot `Attributes` flags in plain words (#1303). The .pop file
// gets the flag itself.

import type { BOT_ATTRIBUTES } from "./mission";

type BotFlag = (typeof BOT_ATTRIBUTES)[number];

interface FlagInfo {
	flag: BotFlag;
	hint?: string;
	label: string;
}

export const FLAG_GROUPS: readonly {
	flags: readonly FlagInfo[];
	title: string;
}[] = [
	{
		flags: [
			{
				flag: "MiniBoss",
				hint: "Counts as a giant. Size and health are set apart.",
				label: "Giant",
			},
			{ flag: "UseBossHealthBar", label: "Boss health bar" },
			{ flag: "AlwaysCrit", label: "Always crits" },
			{
				flag: "SpawnWithFullCharge",
				hint: "ÜberCharge or banner ready.",
				label: "Starts charged",
			},
		],
		title: "Power",
	},
	{
		flags: [
			{ flag: "BulletImmune", label: "Bullets" },
			{ flag: "BlastImmune", label: "Explosions" },
			{ flag: "FireImmune", label: "Fire" },
		],
		title: "Takes no damage from",
	},
	{
		flags: [
			{ flag: "Aggressive", label: "Goes for players first" },
			{ flag: "IgnoreFlag", label: "Leaves the bomb alone" },
			{ flag: "IgnoreEnemies", label: "Ignores players" },
			{ flag: "DisableDodge", label: "Does not dodge" },
			{ flag: "AutoJump", label: "Keeps jumping" },
			{ flag: "AirChargeOnly", label: "Charges only in the air" },
			{ flag: "Parachute", label: "Uses its parachute" },
		],
		title: "Moves",
	},
	{
		flags: [
			{ flag: "AlwaysFireWeapon", label: "Never stops shooting" },
			{ flag: "HoldFireUntilFullReload", label: "Reloads fully first" },
			{ flag: "SuppressFire", label: "Never shoots" },
			{ flag: "ProjectileShield", label: "Medic shield" },
			{ flag: "VaccinatorBullets", label: "Vaccinator: bullets" },
			{ flag: "VaccinatorBlast", label: "Vaccinator: explosions" },
			{ flag: "VaccinatorFire", label: "Vaccinator: fire" },
		],
		title: "Fights",
	},
	{
		flags: [
			{ flag: "TeleportToHint", label: "Engineer teleports in" },
			{ flag: "RetainBuildings", label: "Buildings stay when it dies" },
			{ flag: "RemoveOnDeath", label: "Removed when it dies" },
			{ flag: "BecomeSpectatorOnDeath", label: "Spectates when it dies" },
		],
		title: "Comes and goes",
	},
];
