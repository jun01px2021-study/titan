// Whether two presets dress every class the same way (#2031). No React here.

import {
	type LoadoutPayload,
	samePayload,
} from "@/components/tf2/loadouts/loadout-payload";

export const samePreset = (
	a: readonly LoadoutPayload[],
	b: readonly LoadoutPayload[]
): boolean =>
	a.length === b.length &&
	a.every((one) =>
		b.some((other) => other.class === one.class && samePayload(one, other))
	);
