// A Backbling (#332) as the 3D stage hangs it on a class's back: the same
// model, place and paint as titan-effects gives it in game.
import {
	BACKBLING_BACK,
	backblingModelFile,
	backblingOf,
} from "@hype/contracts/backblings";
import { paintTintAt, parsePaintSpec } from "@hype/contracts/item-paint";
import { parseTitleGradient } from "@hype/contracts/title-gradient-spec";
import type { WeaponClassId } from "@hype/contracts/weapon-loadout";
import type { BackItem, BackPaint } from "@hype/tf-stage";

/** The paint of a copy (#309); none without one, or for one it can't read. */
function paintOf(spec: string | null | undefined): BackPaint | undefined {
	const valid = parsePaintSpec(spec);
	if (!valid) {
		return;
	}
	const gradient = parseTitleGradient(valid);
	const seconds = gradient?.period ?? 0;
	const count = gradient?.stops.length ?? 1;
	const colors = Array.from({ length: count }, (_, index) => {
		const [r, g, b] = paintTintAt(valid, (seconds * index) / count);
		return r * 0x1_00_00 + g * 0x1_00 + b;
	});
	return { colors, seconds };
}

/** `slug` is the item's `function`; undefined when no Backbling has it. */
export function backblingWorn(
	slug: string | null | undefined,
	cls: WeaponClassId,
	paintSpec?: string | null
): BackItem | undefined {
	const backbling = backblingOf(slug);
	if (!backbling) {
		return;
	}
	const { pitch, scale, x, y, yaw, z } = backbling.place;
	const paint = paintOf(paintSpec);
	return {
		angles: [pitch, yaw],
		...(paint ? { paint } : {}),
		position: [x, y, z + BACKBLING_BACK[cls]],
		scale,
		...(backbling.turn ? { turn: backbling.turn } : {}),
		url: backblingModelFile(backbling),
	};
}
