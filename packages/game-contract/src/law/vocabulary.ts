// Words the LAW module speaks: the TF2 classes and teams a filter selects, and
// the module codes whose points are amounts rather than occurrences.

import { MODE_AMOUNT_CODES } from "./mode-amount-codes";

/**
 * Law module codes whose points are amounts (damage, healing, distance, money…)
 * rather than occurrences: the ONE list behind every progress plausibility
 * cap (§9.3), for `quest:*` (`lawModuleClass`) and `challenge:*` / `community:*` /
 * `contract:*` (`progressCap`), so the same objective is capped the
 * same way everywhere. Codes the plugin sends at a fixed pace (`play_time`,
 * `play_active`, `distance`, `distance_air`) also have their own lower rate cap for
 * `challenge:*` / `community:*` / `contract:*` (`LAW_PROGRESS_RATE_CAPS`).
 */
export const LAW_AMOUNT_CODES = [
	"absorb_damage",
	"boss_damage",
	"collect_money",
	"collect_soul",
	"damage",
	"damage_skeleton",
	"damage_supplydrop",
	"damage_tank",
	"damage_vault",
	"distance",
	"distance_air",
	"escort_score",
	"gem",
	"headshot_damage",
	"heal",
	"heal_building",
	"play_active",
	"play_time",
	"push_payload",
	"resist_damage",
	"shield_damage",
	"spend_credits",
	"teleport_distance",
	"xp",
	...MODE_AMOUNT_CODES,
] as const;

export const TF_CLASSES = [
	"scout",
	"soldier",
	"pyro",
	"demoman",
	"heavy",
	"engineer",
	"medic",
	"sniper",
	"spy",
] as const;
export type TfClass = (typeof TF_CLASSES)[number];

export const TF_TEAMS = ["red", "blue", "spectator"] as const;
export type TfTeam = (typeof TF_TEAMS)[number];
