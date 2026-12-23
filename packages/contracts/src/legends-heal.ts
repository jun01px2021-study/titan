// How a legend heals (#1002), after Renown's community boss: passive regen
// with a named source (slower in the deeper phases), a missed order, a
// sabotage order nobody stopped (regen speeds up), a healer escort with its
// own health, a counterattack after a quiet day and a once-only second wind.
// Every number is per legend (by slot) and a share of its bar, so a roster
// change of max health keeps the balance. Pure: the API, the jobs, the game
// plugin's text and the tests share it. Exported through ./legends-hunt.
import { z } from "zod";

import type { LegendOrderCode, LegendPhase } from "./legends-fight";

const HOUR_MS = 3_600_000;

/* --------------------------------- config --------------------------------- */

export const LEGEND_HEAL_SOURCES = [
	"regen",
	"missed_order",
	"sabotage",
	"escort",
	"counterattack",
	"second_wind",
] as const;
export type LegendHealSource = (typeof LEGEND_HEAL_SOURCES)[number];

export interface LegendEscortConfig {
	/** Share of the community's damage the living escort takes first. */
	damageShare: number;
	/** What it heals the legend an hour of the legend's turn (share of the bar). */
	healPerHour: number;
	/** Its health, as a share of the legend's bar. */
	hpShare: number;
	/** Bonus damage on the legend when it dies (share of the bar). */
	killBonus: number;
	name: string;
	/** It joins once, when the legend reaches this phase. */
	phase: LegendPhase;
}

export interface LegendHealConfig {
	counterattack: {
		/** Heal (share of the bar) after a day with less community damage than `minDamage`. */
		heal: number;
		/** Community damage a day (share of the bar) that holds it off. */
		minDamage: number;
	};
	escort: LegendEscortConfig | null;
	/** A missed order heals this share of the bar (`healOnMiss`). */
	healOnMiss: number;
	regen: {
		/** Named source, shown with every regen heal ("Repair crew"). */
		label: string;
		/** Share of the bar an hour of the legend's rotation turn. */
		perHour: number;
		/** Regen times this in each phase (`regenMultiplier`). */
		phaseMultiplier: Record<LegendPhase, number>;
	};
	sabotage: {
		/** Chance a day that one of the drawn orders is a sabotage order. */
		chance: number;
		label: string;
		/** Regen times this from a missed sabotage order to the next filled order. */
		regenMultiplier: number;
	};
	secondWind: {
		/** Below this share of the bar it heals back to `to`, once. */
		below: number;
		/** Filling this order of the day first stops it for good. */
		order: LegendOrderCode;
		to: number;
	};
}

const PHASE_REGEN: Record<LegendPhase, number> = {
	armour: 1,
	lastStand: 0.5,
	weakPoint: 0.75,
};

/**
 * One legend's config from its own numbers. Regen runs only during the
 * legend's rotation turn (about 3 h 26 min a day while all seven stand, longer
 * with fewer), so 0.2% an hour is about 0.7% of the bar a day at full speed.
 */
function healConfig(
	label: string,
	perHour: number,
	escortName: string,
	escortPhase: LegendPhase
): LegendHealConfig {
	return {
		counterattack: { heal: 0.015, minDamage: 0.02 },
		escort: {
			damageShare: 0.25,
			healPerHour: 0.0025,
			hpShare: 0.01,
			killBonus: 0.01,
			name: escortName,
			phase: escortPhase,
		},
		healOnMiss: 0.01,
		regen: { label, perHour, phaseMultiplier: PHASE_REGEN },
		sabotage: { chance: 0.3, label: "Sabotage", regenMultiplier: 2 },
		secondWind: { below: 0.1, order: "robot", to: 0.2 },
	};
}

/** Per legend slot (1 to 7); later legends heal a little faster. */
export const LEGEND_HEAL_CONFIG: Readonly<Record<number, LegendHealConfig>> = {
	1: healConfig("Repair crew", 0.002, "Field Medic", "weakPoint"),
	2: healConfig("Field medics", 0.002, "Combat Medic", "weakPoint"),
	3: healConfig("Scrap furnace", 0.0022, "Battle Medic", "weakPoint"),
	4: healConfig("Nanite swarm", 0.0024, "Uber Medic", "weakPoint"),
	5: healConfig("Overclocked core", 0.0026, "Quick-Fix Medic", "lastStand"),
	6: healConfig("Backup generator", 0.0028, "Kritz Medic", "lastStand"),
	7: healConfig("Supply drop", 0.003, "Vaccinator Medic", "lastStand"),
};

/** A legend's heal config (slot 1's for an unknown slot). */
export function legendHealConfig(slot: number): LegendHealConfig {
	const config = LEGEND_HEAL_CONFIG[slot] ?? LEGEND_HEAL_CONFIG[1];
	if (!config) {
		throw new Error("legend heal config missing");
	}
	return config;
}

/** Heal events kept in the fight read and the plugin's poll. */
export const LEGEND_HEAL_EVENTS_MAX = 20;

/* ---------------------------------- math ---------------------------------- */

/**
 * Regen for `elapsedMs` of the legend's turn in a phase, sped up while a
 * sabotage is in force. Fractions of a point are dropped.
 */
export function legendRegenHeal(
	config: LegendHealConfig,
	maxHealth: number,
	phase: LegendPhase,
	elapsedMs: number,
	sabotaged: boolean
): number {
	if (elapsedMs <= 0 || maxHealth <= 0) {
		return 0;
	}
	const speed = sabotaged ? config.sabotage.regenMultiplier : 1;
	const perHour =
		maxHealth * config.regen.perHour * config.regen.phaseMultiplier[phase];
	return Math.floor((perHour * speed * elapsedMs) / HOUR_MS);
}

/** The escort's heal for `elapsedMs` of the legend's turn. */
export function legendEscortHeal(
	escort: LegendEscortConfig,
	maxHealth: number,
	elapsedMs: number
): number {
	if (elapsedMs <= 0 || maxHealth <= 0) {
		return 0;
	}
	return Math.floor((maxHealth * escort.healPerHour * elapsedMs) / HOUR_MS);
}

/**
 * What a heal really adds: never above the bar, nothing on a beaten legend.
 * `damage` is the pool taken so far (0..maxHealth).
 */
export function legendCapHeal(
	amount: number,
	damage: number,
	maxHealth: number,
	beaten: boolean
): number {
	if (beaten || amount <= 0 || damage >= maxHealth) {
		return 0;
	}
	return Math.max(0, Math.min(Math.floor(amount), Math.floor(damage)));
}

/**
 * Split community damage while the escort lives: its share goes to the
 * escort first (never more than the health it has left), the rest to the
 * legend.
 */
export function legendEscortSplit(
	damage: number,
	escortHp: number,
	share: number
): { escort: number; legend: number } {
	if (damage <= 0 || escortHp <= 0) {
		return { escort: 0, legend: Math.max(0, damage) };
	}
	const escort = Math.min(escortHp, Math.floor(damage * share));
	return { escort, legend: damage - escort };
}

/** The counterattack heal after a day with `dayDamage` community damage, or 0. */
export function legendCounterattackHeal(
	config: LegendHealConfig,
	maxHealth: number,
	dayDamage: number
): number {
	if (dayDamage >= maxHealth * config.counterattack.minDamage) {
		return 0;
	}
	return Math.round(maxHealth * config.counterattack.heal);
}

/**
 * The second wind: `heal` when the bar left drops below the line and it was
 * never used, `prevented` when the linked order was filled first. Either
 * way it is spent.
 */
export function legendSecondWind(
	config: LegendHealConfig,
	damage: number,
	maxHealth: number,
	used: boolean,
	orderFilled: boolean
): { heal: number; prevented: boolean; spent: boolean } {
	const left = maxHealth - damage;
	if (used || maxHealth <= 0 || left <= 0) {
		return { heal: 0, prevented: false, spent: false };
	}
	if (left >= maxHealth * config.secondWind.below) {
		return { heal: 0, prevented: false, spent: false };
	}
	if (orderFilled) {
		return { heal: 0, prevented: true, spent: true };
	}
	const heal = Math.round(maxHealth * config.secondWind.to) - left;
	return { heal: Math.max(0, heal), prevented: false, spent: true };
}

const HASH_MOD = 2_147_483_647;

/** Whether a legend's day has a sabotage order (a fixed draw). */
export function legendSabotageDay(
	config: LegendHealConfig,
	legendKey: string,
	day: number
): boolean {
	let h = 11;
	const text = `${legendKey}:${day}:sabotage`;
	for (let i = 0; i < text.length; i += 1) {
		h = (h * 131 + text.charCodeAt(i)) % HASH_MOD;
	}
	return h % 1000 < config.sabotage.chance * 1000;
}

/** "2,000" (the numbers in news and chat). */
export function legendHealNumber(amount: number): string {
	return Math.round(amount).toLocaleString("en-US");
}

/** "Legend I · Jun healed 2,000 HP: missed order" (feed and game chat). */
export function legendHealText(
	title: string,
	amount: number,
	label: string
): string {
	return `${title} healed ${legendHealNumber(amount)} HP: ${label}`;
}

/* --------------------------------- schemas -------------------------------- */

/** One heal of a legend: the site's green tick-up and the game's chat line. */
export const legendHealEventSchema = z.object({
	amount: z.number().int(),
	at: z.string(),
	id: z.string(),
	label: z.string(),
	/** The legend's slot (1 to 7). */
	legend: z.number().int(),
	source: z.enum(LEGEND_HEAL_SOURCES),
	/** Ready to print: "Legend I · Jun healed 2,000 HP: missed order". */
	text: z.string(),
});
export type LegendHealEvent = z.infer<typeof legendHealEventSchema>;

/** The healer escort while it lives. */
export const legendEscortSchema = z.object({
	healPerHour: z.number().int(),
	hp: z.number().int(),
	maxHp: z.number().int(),
	name: z.string(),
});
export type LegendEscort = z.infer<typeof legendEscortSchema>;

/** A sabotage order still open, or one nobody stopped (regen sped up). */
export const legendSabotageSchema = z.object({
	endsAt: z.string(),
	label: z.string(),
});
export type LegendSabotage = z.infer<typeof legendSabotageSchema>;
