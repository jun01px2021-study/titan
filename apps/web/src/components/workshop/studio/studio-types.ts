// What the Workshop studio makes, shared by the button in the form and the
// tools behind it (types only, so the form does not load the studio).

/** `sprite`: an emote or AFK sprite. `trail`: a trail's texture. `clip`: a
 * short moving picture that shows any submission. */
export type StudioTool = "clip" | "sprite" | "trail";

/** Addresses of the uploaded files. */
export interface StudioResult {
	/** The item's file: moving when the sprite is. */
	file: string;
	/** Its picture: always still for a sprite or a trail. */
	image: string;
}
