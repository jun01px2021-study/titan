// What a number of a mission file comes to, in words (#919, #1618): "1 min
// 30 s", "80%", "wave 3". A value the key list explains itself ("0 means
// forever") says that. "" where the unit is not known: nothing is guessed.

import type { KeyInfo } from "@hype/contracts/mvm/catalog/keys";

import { numberOf } from "@/lib/mvm/numbers";

type Says = (value: number) => string;

/** Rafmod writes "for ever" and "every wave" as this many. */
const NO_LIMIT = 9999;
const MINUTE = 60;

const amount = (value: number) =>
	value.toLocaleString("en-US", { maximumFractionDigits: 3 });

const counted =
	(one: string, more = `${one}s`): Says =>
	(value) =>
		`${amount(value)} ${value === 1 ? one : more}`;

const seconds = counted("second");

/** A time in words; below zero is a sign to the game, not a time. */
export function timeSays(value: number): string {
	if (value < 0) {
		return "";
	}
	if (value >= NO_LIMIT) {
		return "No limit";
	}
	if (value < MINUTE) {
		return seconds(value);
	}
	const rest = value % MINUTE;
	const minutes = `${amount(Math.floor(value / MINUTE))} min`;
	return rest > 0 ? `${minutes} ${amount(rest)} s` : minutes;
}

const wave: Says = (value) =>
	value >= NO_LIMIT ? "Every wave" : `Wave ${amount(value)}`;
const percent: Says = (value) => `${amount(value * 100)}%`;
const times: Says = (value) =>
	value === 1 ? "Normal" : `${amount(value)} times`;
const notBelowZero =
	(says: Says): Says =>
	(value) =>
		value < 0 ? "" : says(value);

const health: Says = notBelowZero((value) => `${amount(value)} health`);
const damage: Says = notBelowZero((value) => `${amount(value)} damage`);
const units = counted("unit");
const reach = notBelowZero(units);
const speed: Says = notBelowZero((value) => `${units(value)} a second`);
const degrees = counted("degree");
const robots = counted("robot");
const players = notBelowZero(counted("player"));
const charges = counted("charge");

/** What the keys count, by the name the file writes. */
const BY_UNIT: readonly (readonly [says: Says, keys: string])[] = [
	[timeSays, "PlayerMiniBossMinRespawnTime RemoveGrapplingHooks"],
	[wave, "BeginAtWave AllowedMinWave AllowedMaxWave CustomWaveNumber"],
	[counted("wave"), "RunForThisManyWaves CustomMaxWaveNumber"],
	[robots, "TotalCount MaxActive SpawnCount DesiredCount Count RobotLimit"],
	[
		players,
		`MaxRedPlayers AllowJoinTeamBlueMax MaxSpectators Scout Sniper Soldier
		Demoman Medic Heavyweapons Pyro Spy Engineer Civilian`,
	],
	[charges, "VacNumCharges Charges Limit"],
	[counted("skeleton"), "MaxActiveSkeletons"],
	[counted("refund"), "RespecLimit"],
	[counted("buyback"), "BuybacksPerWave"],
	[counted("level"), "MaxLevel"],
	[counted("kill"), "AddSentryBusterWhenKillCountExceeds"],
	[counted("time"), "Repeats NextSpawnerClone"],
	[damage, "AddSentryBusterWhenDamageDealtExceeds RingOfFire"],
	[
		health,
		"Health HHHHealthBase HHHHealthPerPlayer IfHealthBelow IfHealthAbove",
	],
	[
		times,
		`Scale PlayerScale DefaultMiniBossScale DamageMultiplier
		BodyPartScaleSpeed AimTrackingIntervalMultiplier StuckTimeMultiplier
		RocketSpeed`,
	],
	[percent, "ConchHealthOnHit"],
	[speed, "Speed MaxSpeedLimit MaxEntitySpeed AimLeadProjectileSpeed"],
	[units, "OffsetZ X Y Z"],
	[
		reach,
		`PursueRange NodeReachRange MaxVisionRange FormationSize HHHAttackRange
		HHHChaseRange HHHQuitRange HHHTerrifyRange EngineerPushRange
		SentryHintBombForwardRange SentryHintBombBackwardRange
		SentryHintMinDistanceFromBomb GrapplingHookRange DesiredAttackRange
		MoveBehindEnemy KeepAwayRadius MinTargetRange MaxTargetRange Distance`,
	],
	[degrees, "Pitch Yaw Roll"],
	[notBelowZero(degrees), "FOV MaxAimError"],
];

const GAP = /\s+/;
const UNITS = new Map(
	BY_UNIT.flatMap(([says, keys]) =>
		keys.split(GAP).map((key) => [key.toLowerCase(), says] as const)
	)
);

const TIME = /^seconds\b|\bin seconds\b/i;
const CHARGES = /^charges\b/i;
const MONEY = /\b(credits?|money)\b/i;
/** "0 means forever", "-1 keeps the normal amount", "75 is normal". */
const SPECIAL =
	/(?:^|, )(-?\d+(?:\.\d+)?) (is|means|keeps|turns|bans) ([^,]+)/g;
const ARTICLE = /^(?:an?|the) /;

function specialWords(verb: string, rest: string): string {
	if (verb === "bans") {
		return "Banned";
	}
	if (verb === "turns") {
		return "Off";
	}
	const plain = (rest.split(" or ")[0] ?? "").trim().replace(ARTICLE, "");
	return `${plain.charAt(0).toUpperCase()}${plain.slice(1)}`;
}

/** What the explanation of the key says about this very number. */
function specialOf(means: string, value: number): string {
	for (const [, number, verb = "", rest = ""] of means.matchAll(SPECIAL)) {
		if (Number(number) === value) {
			return specialWords(verb, rest);
		}
	}
	return "";
}

function unitOf({ key, max, means, min }: KeyInfo): Says | undefined {
	if (TIME.test(means)) {
		return timeSays;
	}
	if (CHARGES.test(means)) {
		return charges;
	}
	// Chances and shares go from nothing to all of it.
	if (max === 1 && (min ?? 0) >= 0) {
		return percent;
	}
	const known = UNITS.get(key.toLowerCase());
	return known ?? (MONEY.test(means) ? counted("credit") : undefined);
}

/** A number of this key in words, "" when there is nothing to add. */
export function numberSays(info: KeyInfo, text: string): string {
	const value = numberOf(text);
	return value === null
		? ""
		: specialOf(info.means, value) || (unitOf(info)?.(value) ?? "");
}

/** The same for the field: an empty one says what the game does by itself. */
export function fieldSays(info: KeyInfo, text: string): string {
	if (text.trim()) {
		return numberSays(info, text);
	}
	const usual = numberSays(info, info.fallback);
	return usual ? `Default: ${usual}` : "";
}
