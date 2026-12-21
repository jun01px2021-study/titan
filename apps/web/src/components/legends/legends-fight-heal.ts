// Pure helpers of a legend's heals on the site (#1002): the green tick-up on
// the health bars, the escort's bar, and the heal lines in the fight's news.
// Every heal field may be missing on an older API, so each read treats
// undefined as none and the page never breaks during a rollout. No React, so
// they are tested on their own.
import type {
	LegendEscort,
	LegendFight,
	LegendHealEvent,
	LegendSabotage,
} from "@hype/contracts/legends-hunt";
import { fullNumber } from "@hype/contracts/number-format";

import type { LegendsNewsLine } from "./legends-fight-text";

/** A heal shows on the bar for this long after it landed. */
export const HEAL_TICK_MS = 5 * 60_000;

/** Lines in the fight's news once heals join the bot's posts. */
export const FIGHT_FEED_MAX = 8;

/** A time to sort by (0 for one that is not a date). */
const timeOf = (value: string) => Date.parse(value) || 0;

/** The fight's heal fields as an older API may send them (absent). */
type HealFields = Partial<Pick<LegendFight, "escort" | "heals" | "sabotage">>;

/** The legend's recent heals, newest first; [] when the API sent none. */
export function fightHeals(
	fight: HealFields | null | undefined
): LegendHealEvent[] {
	const heals = fight?.heals;
	if (!Array.isArray(heals)) {
		return [];
	}
	return [...heals].sort((a, b) => timeOf(b.at) - timeOf(a.at));
}

/** The healer escort while it lives, else null. */
export function fightEscort(
	fight: HealFields | null | undefined
): LegendEscort | null {
	return fight?.escort ?? null;
}

/** The sabotage in force, else null. */
export function fightSabotage(
	fight: HealFields | null | undefined
): LegendSabotage | null {
	return fight?.sabotage ?? null;
}

/** The newest heal on the bar: where it started and ended, and its label. */
export interface HealTick {
	/** Where the bar stood before the heal, 0 to 100. */
	from: number;
	id: string;
	/** "+2,000 HP, Repair crew". */
	text: string;
	/** Where the bar stands now, 0 to 100. */
	to: number;
}

/** "Repair crew" from "repair crew" (labels may come lower case). */
function capitalised(label: string): string {
	const text = label.trim();
	return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "+2,000 HP, Repair crew"; "+2,000 HP" without a label. */
export function healTickText(amount: number, label: string): string {
	const head = `+${fullNumber(Math.round(amount))} HP`;
	const name = capitalised(label);
	return name ? `${head}, ${name}` : head;
}

/**
 * The newest heal as a green segment on the bar, while it is fresh (the
 * last few minutes): from the health before it to the health now. Null
 * with no heal, an old one, or a bar with nothing to show.
 */
export function healTick(
	heals: readonly LegendHealEvent[],
	health: number,
	maxHealth: number,
	nowMs: number
): HealTick | null {
	const [heal] = heals;
	if (!heal || heal.amount <= 0 || maxHealth <= 0) {
		return null;
	}
	const at = Date.parse(heal.at);
	if (!Number.isFinite(at) || Math.abs(nowMs - at) > HEAL_TICK_MS) {
		return null;
	}
	const left = Math.min(Math.max(0, health), maxHealth);
	if (left <= 0) {
		return null;
	}
	const before = Math.max(0, left - heal.amount);
	return {
		from: (before * 100) / maxHealth,
		id: heal.id,
		text: healTickText(heal.amount, heal.label),
		to: (left * 100) / maxHealth,
	};
}

/** The escort's health left, 0 to 100, whole. */
export function escortPercent(escort: Pick<LegendEscort, "hp" | "maxHp">) {
	if (escort.maxHp <= 0) {
		return 0;
	}
	const share = Math.round((Math.max(0, escort.hp) / escort.maxHp) * 100);
	return Math.min(100, share);
}

/**
 * "Healing prevented 12,000 HP": the heals the community stopped (#1002,
 * filled orders, a stopped second wind or counterattack, a killed escort)
 * from the legend's stats. Null for none, or an older API without it.
 */
export function healPreventedText(
	totals: { healPrevented?: number } | null | undefined
): string | null {
	const amount = Math.round(totals?.healPrevented ?? 0);
	if (!(Number.isFinite(amount) && amount > 0)) {
		return null;
	}
	return `Healing prevented ${fullNumber(amount)} HP`;
}

/**
 * A line of the fight's news: a bot post, or a heal (green) with its ready
 * line ("Poot Man healed 2,000 HP: missed order") as the title and no text.
 */
export interface FightFeedLine extends LegendsNewsLine {
	heal: boolean;
}

/**
 * The bot's posts and the legend's heals in one list, newest first, at most
 * `FIGHT_FEED_MAX`. A heal the bot also posted shows once, as the post.
 */
export function fightFeed(
	news: readonly LegendsNewsLine[],
	heals: readonly LegendHealEvent[]
): FightFeedLine[] {
	const posted = new Set(news.flatMap((line) => [line.title, line.text]));
	const lines: FightFeedLine[] = news.map((line) => ({ ...line, heal: false }));
	for (const heal of heals) {
		if (heal.text && !posted.has(heal.text)) {
			lines.push({
				at: heal.at,
				heal: true,
				id: `heal-${heal.id}`,
				text: "",
				title: heal.text,
			});
		}
	}
	return lines
		.sort((a, b) => timeOf(b.at) - timeOf(a.at))
		.slice(0, FIGHT_FEED_MAX);
}
