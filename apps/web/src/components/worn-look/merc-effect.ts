// TF2's own Unusual effects on the stage's merc (createMercStage's
// `playEffect`): each where TF2 puts it, over the head, around the body or on
// the weapon; and a killstreaker in the eyes. The particle player loads with
// the first effect asked for; one that does not load leaves the merc as he is.

import { effectGroupOf } from "@hype/contracts/wardrobe-tf2";
import type { PlayEffect } from "@hype/tf-stage";

import type { EffectSpot, MercEffect } from "./merc-effect-load";

/** How long an effect has already been playing when it first shows. */
const WARM = 4;
/** The longest step at once, after the stage was out of view. */
const MAX_STEP = 0.1;
/** The height the view holds: an effect reaches over the hat, or all round. */
const ROOM: Record<EffectSpot, number | undefined> = {
	eyes: undefined,
	hat: 1.2,
	taunt: 1.35,
	weapon: undefined,
};

export const playMercEffect: PlayEffect = (id, on) => {
	const group = on.eyes ? "eyes" : effectGroupOf(id);
	if (on.head && group !== "hat") {
		return null;
	}
	let gone = false;
	let effect: MercEffect | null = null;
	let time = WARM;
	let last: number | null = null;
	const ready = import("./merc-effect-load")
		.then(({ loadMercEffect }) => loadMercEffect(id, group, on))
		.then((loaded) => {
			if (gone) {
				loaded?.dispose();
				return;
			}
			effect = loaded;
			on.changed();
		})
		.catch(() => undefined);
	return {
		dispose() {
			gone = true;
			effect?.dispose();
			effect = null;
		},
		loaded: () => effect !== null,
		ready,
		room: ROOM[group],
		update(seconds) {
			if (!on.still && last !== null) {
				time += Math.min(Math.max(seconds - last, 0), MAX_STEP);
			}
			last = seconds;
			effect?.moveTo(time);
		},
	};
};
