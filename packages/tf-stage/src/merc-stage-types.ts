// What a page asks of the merc stage (merc-stage.ts) and what it gets.

import type { LightId } from "./lighting";
import type { MercPose } from "./merc-build";
import type { MercFigure, MercSpec } from "./merc-spec";
import type { StageCoreOptions } from "./stage-core";
import type { PlayEffect } from "./stage-effect";

export interface MercStageOptions extends StageCoreOptions {
	/** For a cut-out picture (apps/web/scripts/wardrobe-art): no shadow and no
	 * light under his feet, and the camera far enough back that arms and legs
	 * stay in view in any clip. Off by default. */
	cutout?: boolean;
	/** Stands him on the bottom edge of the canvas: a level camera puts the
	 * front of his soles on the edge, for every class, pose, weapon and
	 * canvas size, so a page can stand the canvas on something (a podium
	 * block) and draw his shadow there; the stage draws none. Off by
	 * default: the loadout's view, his feet some way above the bottom. */
	grounded?: boolean;
	/** Drag to turn, click to jump. On by default. */
	interactive?: boolean;
	/** Called with who stands there, just before "ready", and again when the
	 * canvas changes size. */
	onFigure?: (figure: MercFigure) => void;
	/** Called as the stage loads a merc, shows it, or fails to (with why). */
	onState?: (state: "loading" | "ready" | "failed", error?: unknown) => void;
	/** Plays an unusual effect asked for by TF2's own id, with the game's
	 * particles. Without it the stage draws the few it knows itself. */
	playEffect?: PlayEffect;
	/** Holds still: no breathing, no clip, no spin, no jump. Follows the
	 * user's prefers-reduced-motion setting by default. */
	reducedMotion?: boolean;
	/** Classes keep their size next to each other (a Scout is shorter than a
	 * Heavy) when the view frames every class alike. On by default. */
	relativeHeights?: boolean;
}

export interface MercStage {
	dispose: () => void;
	/** Jumps on the spot and lands. The first jump loads the class's clips
	 * and spins him while they come in; a head, or a class without them,
	 * only spins. */
	jump: () => Promise<void>;
	/** Turns him back to how he first stood. */
	reset: () => void;
	/** Goes in on his face and chest, or back out to all of him; it stays so
	 * for the next merc. A head is close already. */
	setCloseUp: (close: boolean) => void;
	/** Changes the light mood (Studio, 2Fort noon, Dusk, Spotlight). */
	setLight: (light: LightId) => void;
	/** Shows this merc once it is built; answers false if it could not be. */
	setMerc: (spec: MercSpec) => Promise<boolean>;
	/** Poses the merc on stage again, without rebuilding it. A head keeps
	 * its pose. */
	setPose: (pose: MercPose) => void;
	setYaw: (yaw: number) => void;
	/** 1 is the view as it frames him; 2 is twice as large. It stays so for
	 * the next merc. */
	setZoom: (zoom: number) => void;
	/** Spins the merc once around. */
	spin: () => void;
}
