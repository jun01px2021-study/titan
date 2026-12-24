/**
 * The unusual effect over the climber's head, from the game's own particle
 * data: the same player and the same files as the site's other 3D figures
 * (worn-look/fx-player), so every effect TF2 has works here, not only the
 * few that are drawn by hand. Loaded only for a climber whose own hat has
 * an effect.
 */

import type { Object3D, Scene } from "three";

import { LOST_FX_BASE } from "@/components/commerce/plus-lost";
import { dropEffect } from "@/components/worn-look/drop-effect";
import { type Effect, loadEffect } from "@/components/worn-look/fx-player";
import { prefersReducedMotion } from "@/lib/a11y";

/** The moment of the effect that stands still when nothing may move, in
 * seconds: late enough that all of it is there. */
const STILL = 4;

export interface HeadEffectOptions {
	/** The head bone it follows. */
	head: Object3D;
	/** The effect's id in the game's own list. */
	id: number;
	/** How large the climber is drawn (1 is the game's own size). */
	scale: number;
	scene: Scene;
}

export interface HeadEffect {
	dispose: () => void;
	/** Moves it to his head and on by `dt` seconds. */
	update: (dt: number) => void;
}

/** Plays an effect over a head once its files are here. One the site has no
 * file for draws nothing; the hat stays on. */
export function playHeadEffect({
	head,
	id,
	scale,
	scene,
}: HeadEffectOptions): HeadEffect {
	const still = prefersReducedMotion();
	let effect: Effect | null = null;
	let gone = false;
	let time = 0;
	loadEffect(LOST_FX_BASE, id, scene, head, { scale })
		.then((loaded) => {
			if (gone) {
				dropEffect(loaded);
			} else {
				effect = loaded;
			}
		})
		.catch(() => undefined);
	return {
		dispose() {
			gone = true;
			if (effect) {
				dropEffect(effect);
				effect = null;
			}
		},
		update(dt) {
			if (effect) {
				time += dt;
				effect.update(still ? STILL : time);
			}
		},
	};
}
