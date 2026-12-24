// Timed event effects (#381, #391, #392, #338): what the events of the website
// switch on inside the game. The `eventEffects` server section tells a server
// the ones running there now or starting soon; titan-seasonal effects.sp
// starts and ends each at its own time.
import { z } from "zod";

import { defineServerSection } from "../../registry";

/**
 * The kinds of @hype/contracts/event-effects (staff set those on an event; a
 * test keeps the two lists equal), plus `itemBoxes`: the weekend's item boxes,
 * which no event is needed for.
 */
export const EVENT_EFFECTS = [
	"supply",
	"allCrits",
	"armageddon",
	"bossFight",
	"itemBoxes",
] as const;

/** At most this many in the section, soonest first. */
export const EVENT_EFFECTS_MAX = 10;

export const EventEffectSchema = z.object({
	/** Unix seconds. */
	endsAt: z.number().int(),
	kind: z.enum(EVENT_EFFECTS),
	/** How often supplies come, in percent of normal: 200 is twice as often. */
	percent: z.number().int().min(100).max(500),
	/** Unix seconds. */
	startsAt: z.number().int(),
	/** The event's name. */
	title: z.string().max(80),
});
export type EventEffectGame = z.infer<typeof EventEffectSchema>;

export const EventEffectsServerSectionSchema = z.object({
	list: z.array(EventEffectSchema).max(EVENT_EFFECTS_MAX),
});
export type EventEffectsServerSection = z.infer<
	typeof EventEffectsServerSectionSchema
>;

export const eventEffectsServerSection = defineServerSection({
	description:
		"Timed event effects of this server, running now or starting within 7 days: more supplies, all crits, a nuke each, boss fights, and the weekend's item boxes.",
	domain: "presentation-gamemodes",
	name: "eventEffects",
	schema: EventEffectsServerSectionSchema,
});
