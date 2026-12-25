// TF2's own item colours, by quality: the colour an item's name and frame
// take in the game's backpack.

import {
	type ItemSpec,
	paintById,
	QUALITIES,
	QUALITY_COLOR,
	QUALITY_NAMES,
	type Quality,
	TF2_UNIQUE,
} from "@hype/contracts/tf2-trading";

/** The qualities to pick from, any first. */
export const QUALITY_OPTIONS = [
	{ label: "Any quality", mark: { color: null }, value: "" },
	...QUALITIES.map((id) => ({
		label: QUALITY_NAMES[id],
		mark: { color: QUALITY_COLOR[id] },
		value: id,
	})),
];

/** A picked option as a quality; "" for any. */
export function qualityOf(value: string | null): Quality | "" {
	return QUALITIES.find((known) => known === value) ?? "";
}

/** The colour of an item of this quality; the yellow of a Unique for none. */
export function qualityColor(quality: Quality | undefined): string {
	return quality ? QUALITY_COLOR[quality] : TF2_UNIQUE;
}

/** What a spec says beside its name: craft number, paint, uncraftable. */
export function specNotes(spec: ItemSpec): string[] {
	const notes: string[] = [];
	if (spec.craftable === false) {
		notes.push("Uncraftable");
	}
	if (spec.craftNumber !== undefined) {
		notes.push(`Craft #${spec.craftNumber}`);
	}
	const paint = spec.paint === undefined ? undefined : paintById(spec.paint);
	if (paint) {
		notes.push(`Painted ${paint.name}`);
	}
	return notes;
}
