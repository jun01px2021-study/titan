// The keys the stock game reads in each block of a mission (#919). Small, so
// the server and the first load can check a mission without the catalog.

import type { KvNode } from "./keyvalues";

/** Key names as the game compares them. */
export const lowerSet = (keys: readonly string[]) =>
	new Set(keys.map((key) => key.toLowerCase()));

/** Keys the stock game reads in each kind of block, besides the editor's own. */
const STOCK_KEYS = {
	bot: lowerSet([
		"Template",
		"Class",
		"Name",
		"ClassIcon",
		"Skill",
		"Health",
		"Scale",
		"WeaponRestrictions",
		"BehaviorModifiers",
		"Attributes",
		"Item",
		"ItemAttributes",
		"CharacterAttributes",
		"MaxVisionRange",
		"AutoJumpMin",
		"AutoJumpMax",
		"Tag",
		"TeleportWhere",
		"EventChangeAttributes",
	]),
	mission: lowerSet([
		"Objective",
		"InitialCooldown",
		"Where",
		"BeginAtWave",
		"RunForThisManyWaves",
		"CooldownTime",
		"DesiredCount",
	]),
	schedule: lowerSet([
		"StartingCurrency",
		"RespawnWaveTime",
		"FixedRespawnWaveTime",
		"CanBotsAttackWhileInSpawnRoom",
		"AddSentryBusterWhenDamageDealtExceeds",
		"AddSentryBusterWhenKillCountExceeds",
		"Advanced",
		"IsEndless",
		"EventPopfile",
		"Templates",
		"Mission",
		"Wave",
		"RandomPlacement",
		"PeriodicSpawn",
	]),
	tank: lowerSet([
		"Health",
		"Speed",
		"Name",
		"Skin",
		"StartingPathTrackNode",
		"OnKilledOutput",
		"OnBombDroppedOutput",
	]),
	wave: lowerSet([
		"StartWaveOutput",
		"InitWaveOutput",
		"DoneOutput",
		"WaitWhenDone",
		"Checkpoint",
		"Sound",
		"Description",
		"WaveSpawn",
	]),
	waveSpawn: lowerSet([
		"Name",
		"Template",
		"WaitForAllSpawned",
		"WaitForAllDead",
		"Where",
		"TotalCount",
		"MaxActive",
		"SpawnCount",
		"WaitBeforeStarting",
		"WaitBetweenSpawns",
		"WaitBetweenSpawnsAfterDeath",
		"StartWaveWarningSound",
		"FirstSpawnWarningSound",
		"LastSpawnWarningSound",
		"DoneWarningSound",
		"StartWaveOutput",
		"FirstSpawnOutput",
		"LastSpawnOutput",
		"DoneOutput",
		"TotalCurrency",
		"Support",
		"RandomSpawn",
		"TFBot",
		"Tank",
		"Squad",
		"RandomChoice",
		"Mob",
		"SentryGun",
	]),
} as const;

/** The kinds of block a mission is made of. */
export type BlockKind = keyof typeof STOCK_KEYS;

/** Keys of `extra` the stock game does not read in a block of this kind. */
export function nonStockKeys(kind: BlockKind, extra: readonly KvNode[]) {
	return extra
		.map((node) => node.key)
		.filter((key) => !STOCK_KEYS[kind].has(key.toLowerCase()));
}
