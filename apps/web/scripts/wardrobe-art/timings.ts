// How long each moving Wardrobe item is filmed and when its still is taken,
// both in seconds from its start (render-wardrobe-art.ts). TF2's animations
// are filmed whole, on the Soldier; an effect for one round of what it does.

interface Timing {
	seconds: number;
	still: number;
}

const TIMINGS: Record<string, Timing> = {
	"avatar-afk": { seconds: 4.067, still: 3.3 },
	"avatar-air-five": { seconds: 4.167, still: 2.1 },
	"avatar-best-of-nine": { seconds: 6.933, still: 4.5 },
	"avatar-brave-after": { seconds: 5.867, still: 0.9 },
	"avatar-bump-pending": { seconds: 9.967, still: 8.4 },
	"avatar-extra-credit": { seconds: 6.167, still: 3.2 },
	"avatar-headfirst": { seconds: 4.5, still: 2.8 },
	"avatar-laugh": { seconds: 5, still: 2 },
	"avatar-left-hanging": { seconds: 4.9, still: 0.8 },
	"avatar-peace-talks": { seconds: 4, still: 1.9 },
	"avatar-solo-snap": { seconds: 6.467, still: 2.4 },
	"avatar-tough-crowd": { seconds: 4.567, still: 3.5 },
	"avatar-trophy-speech": { seconds: 3.867, still: 2 },
	"avatar-undefeated": { seconds: 6.733, still: 4.7 },
	"avatar-warm-up": { seconds: 3.067, still: 1.1 },
	"taunt-barn-violation": { seconds: 8.3, still: 0.8 },
	"taunt-cardio": { seconds: 7.5, still: 0.8 },
	"taunt-dropped-it": { seconds: 7.333, still: 2.2 },
	"taunt-frequent-flyer": { seconds: 3.867, still: 0.8 },
	"taunt-house-style": { seconds: 5.933, still: 5.3 },
	"taunt-hr-incident": { seconds: 4.792, still: 3.8 },
	"taunt-indigestion": { seconds: 6.458, still: 2.6 },
	"taunt-kazotsky": { seconds: 11.7, still: 1.6 },
	"taunt-load-bearing-air": { seconds: 9.5, still: 5.2 },
	"taunt-no-license": { seconds: 7.167, still: 3.6 },
	"taunt-patch-notes": { seconds: 5.625, still: 2.3 },
	"taunt-percussive-negotiation": { seconds: 7.292, still: 3.6 },
	"taunt-protagonist-syndrome": { seconds: 5.1, still: 2 },
	"taunt-queue": { seconds: 11.489, still: 4.6 },
	"taunt-unlicensed-wizard": { seconds: 5.1, still: 2 },
	"unusual-arrow-practice": { seconds: 5.2, still: 1.5 },
	"unusual-blizzardy-storm": { seconds: 4, still: 1.2 },
	"unusual-bread-teleport": { seconds: 5, still: 0.4 },
	"unusual-burning-flames": { seconds: 3, still: 1 },
	"unusual-circling-doves": { seconds: 5.6, still: 1 },
	"unusual-circling-heart": { seconds: 4.4, still: 0.8 },
	"unusual-circling-sandvich": { seconds: 6.8, still: 1 },
	"unusual-contested-points": { seconds: 5.2, still: 1 },
	"unusual-falling-paperwork": { seconds: 4, still: 1.5 },
	"unusual-foul-balls": { seconds: 4.4, still: 1 },
	"unusual-ghost-conga": { seconds: 4.2, still: 1 },
	"unusual-hats-on-hats": { seconds: 6, still: 0.2 },
	"unusual-open-jar": { seconds: 4, still: 1.2 },
	"unusual-payload-lap": { seconds: 6, still: 1 },
	"unusual-pocket-sentry": { seconds: 4, still: 0.4 },
	"unusual-pumpkin-committee": { seconds: 4, still: 1 },
	"unusual-rocket-crossfire": { seconds: 5.6, still: 1 },
	"unusual-sticky-halo": { seconds: 5, still: 0.3 },
	"unusual-tiny-abduction": { seconds: 4.5, still: 3.3 },
	"unusual-unboxing-loop": { seconds: 5, still: 3 },
};

/** An item with no line above, such as a stance: one picture, at once. */
const STILL: Timing = { seconds: 4, still: 0 };

export const timing = (id: string): Timing => TIMINGS[id] ?? STILL;

/** An effect never quite repeats, so its end fades into its start. */
export const fadeOf = (id: string): number =>
	id.startsWith("unusual-") ? 0.6 : 0;
