// The clip a merc plays in place of standing in his pose, as the page asked
// for it (MercSpec.act): what is in his hands, and the moment he holds.

import type { TfClass } from "@hype/tf-equipped";

import { holdsWeapon, type LoadedClip } from "./clips";
import type { MercAct } from "./merc-build";
import type { MercSpec } from "./merc-spec";

/** The moment of a taunt a stage that holds still shows, over its length:
 * most start and end with him standing. */
const TAUNT_MOMENT = 0.4;

/** Null when the class has no such clip: he stands in his pose. */
export function actOf(
	cls: TfClass,
	asked: MercSpec["act"],
	loaded: LoadedClip | null,
	still: boolean
): MercAct | null {
	if (!(asked && loaded)) {
		return null;
	}
	const { hold, taunt = false } = asked;
	return {
		armed: !taunt && holdsWeapon(cls, loaded.info),
		clip: loaded.clip,
		hold: hold ?? (taunt && still ? TAUNT_MOMENT : undefined),
	};
}
