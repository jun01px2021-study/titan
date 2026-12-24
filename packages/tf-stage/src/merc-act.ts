// The clip a merc plays in place of standing in his pose, as the page asked
// for it (MercSpec.act): what is in his hands, and the moment he holds.

import type { ActClips, LoadedAct } from "./act-clip";
import type { MercAct } from "./merc-build";

/** The moment of a taunt a stage that holds still shows, over its length:
 * most start and end with him standing. */
const TAUNT_MOMENT = 0.4;

/** Null when the class has no such clip: he stands in his pose. */
export function actOf(
	asked: ActClips | undefined,
	loaded: LoadedAct | null,
	still: boolean
): MercAct | null {
	if (!(asked && loaded)) {
		return null;
	}
	const { hold, taunt = false } = asked;
	return {
		armed: !taunt && loaded.armed,
		clip: loaded.clip,
		hold: hold ?? (taunt && still ? TAUNT_MOMENT : undefined),
	};
}
