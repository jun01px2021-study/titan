// What a timed event switches on inside the game, on the servers it runs on
// (#381, #391, #392, #338). Staff set them on the event itself, as tags, the
// way a scheduled raid is (#383): the event's start and end are the effect's.
// The event form writes these tags, the event page and `!events` read them
// (services/events/event-effects-schedule.ts, titan-seasonal effects.sp).

export const EVENT_EFFECT_KINDS = [
	"supply",
	"allCrits",
	"armageddon",
	"bossFight",
] as const;
export type EventEffectKind = (typeof EVENT_EFFECT_KINDS)[number];

/** How many times more supplies an event can bring. */
export const SUPPLY_MULTIPLIERS = [2, 3, 4, 5] as const;
export type SupplyMultiplier = (typeof SUPPLY_MULTIPLIERS)[number];

/** Every effect tag, in any case. */
export const EVENT_EFFECT_TAG_RE =
	/^(?:supply-x[2-5]|all-crits|armageddon|boss-fight)$/i;

export interface EventEffect {
	kind: EventEffectKind;
	/** One line for players: what it does. */
	label: string;
	/** Only `supply` has more than 1. */
	multiplier: number;
	tag: string;
}

const SWITCHES: Readonly<Record<string, Omit<EventEffect, "tag">>> = {
	"all-crits": {
		kind: "allCrits",
		label: "Every hit is a critical hit on Orange servers",
		multiplier: 1,
	},
	armageddon: {
		kind: "armageddon",
		label: "One free nuke for every player",
		multiplier: 1,
	},
	"boss-fight": {
		kind: "bossFight",
		label: "Bosses attack Orange servers",
		multiplier: 1,
	},
};

export const supplyTag = (multiplier: SupplyMultiplier) =>
	`supply-x${multiplier}`;

/** The effect a tag switches on, or null for any other tag. */
export function eventEffectOf(tag: string): EventEffect | null {
	const name = tag.trim().toLowerCase();
	if (!EVENT_EFFECT_TAG_RE.test(name)) {
		return null;
	}
	const known = SWITCHES[name];
	if (known) {
		return { ...known, tag: name };
	}
	const multiplier = Number(name.slice(-1));
	return {
		kind: "supply",
		label: `${multiplier}x supply drops, supply chests and item boxes`,
		multiplier,
		tag: name,
	};
}

/** The effects of an event, one per kind: the strongest when it has two. */
export function eventEffects(tags: readonly string[]): EventEffect[] {
	return EVENT_EFFECT_KINDS.flatMap((kind) => {
		const found = tags
			.map(eventEffectOf)
			.filter((e): e is EventEffect => e?.kind === kind)
			.sort((a, b) => b.multiplier - a.multiplier);
		return found.slice(0, 1);
	});
}

/** `tags` with the effect `kind` set to `tag`, or taken off with null. */
export function withEffectTag(
	tags: readonly string[],
	kind: EventEffectKind,
	tag: string | null
): string[] {
	const rest = tags.filter((t) => eventEffectOf(t)?.kind !== kind);
	return tag ? [...rest, tag] : rest;
}
