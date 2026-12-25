import type { Group, Object3D, Scene, Texture } from "three";

/** One part of a figure: a rounded stretch between two of its bones. */
export interface BodyPart {
	from: Object3D;
	/** In game units, half as thick as the part is there. */
	radius: number;
	to: Object3D;
}

export interface EffectOptions {
	/**
	 * The figure, for an effect that stands at its feet: particles can start
	 * anywhere on it, and they land on the ground it stands on.
	 */
	body?: BodyPart[] | null;
	/**
	 * The effect's own colour, each part 0 to 1: a killstreaker takes its
	 * sheen's. The game hands it over in control point 9.
	 */
	colour?: readonly [number, number, number];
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
