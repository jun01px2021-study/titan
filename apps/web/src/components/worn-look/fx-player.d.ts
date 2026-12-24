import type { Group, Object3D, Scene, Texture } from "three";

export interface EffectOptions {
	/** Moves it off its anchor, in metres. */
	offset?: [number, number, number];
	/** How large the figure it plays on is drawn (1, the game's own size). */
	scale?: number;
	seed?: number;
}

/** One unusual effect playing on a figure (the game's own particle data). */
export class Effect {
	/** `data` is one fx/<id>.json. */
	constructor(
		data: object,
		textures: Record<string, Texture>,
		scene: Scene,
		anchor: Object3D,
		options?: EffectOptions
	);
	/** Holds the sprite meshes; lives in the scene, not on the figure. */
	group: Group;
	readonly particles: number;
	/** No new particles; the ones in the air live out their time. */
	stopped: boolean;
	textures: Record<string, Texture>;
	/**
	 * Advances to `t` seconds. Steps are fixed, so a given `t` always gives
	 * the same picture.
	 */
	update(t: number): void;
}

/**
 * Loads `<base>fx/<id>.json` and its sprite sheets and attaches the effect
 * to `anchor` (the head bone). `base` ends with a slash.
 */
export function loadEffect(
	base: string,
	id: number,
	scene: Scene,
	anchor: Object3D,
	options?: EffectOptions
): Promise<Effect>;
