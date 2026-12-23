import { WEAR_NAMES } from "../tf2-items/skin";
import { type ItemSpec, KILLSTREAK_NAMES, type Quality } from "./item-spec";

const LEADING_THE = /^The /;

export const QUALITY_NAMES: Readonly<Record<Quality, string>> = {
	collectors: "Collector's",
	community: "Community",
	decorated: "Decorated Weapon",
	genuine: "Genuine",
	haunted: "Haunted",
	normal: "Normal",
	selfmade: "Self-Made",
	strange: "Strange",
	unique: "Unique",
	unusual: "Unusual",
	valve: "Valve",
	vintage: "Vintage",
};

/** TF2's Unique yellow, the colour of every item that is not special. */
export const TF2_UNIQUE = "#e7b53b";

/** TF2's own item colours, by quality. */
export const QUALITY_COLOR: Readonly<Record<Quality, string>> = {
	collectors: "#aa0000",
	community: "#70b04a",
	decorated: "#fafafa",
	genuine: "#4d7455",
	haunted: "#38f3ab",
	normal: "#b2b2b2",
	selfmade: "#70b04a",
	strange: "#cf6a32",
	unique: TF2_UNIQUE,
	unusual: "#8650ac",
	valve: "#a50f79",
	vintage: "#476291",
};

/** Qualities a name says next to an unusual effect; Unusual gives way to it. */
const EFFECT_QUALITIES: ReadonlySet<Quality | undefined> = new Set([
	undefined,
	"decorated",
	"strange",
	"unusual",
]);

/** The quality as a word of the name; undefined where TF2 leaves it out. */
function qualityWord(
	{ quality, skin, wear }: ItemSpec,
	effect: string | undefined
): string | undefined {
	if (!quality || quality === "unique" || (quality === "unusual" && effect)) {
		return;
	}
	// A skin or a wear already says that an item is decorated.
	return quality === "decorated" && (skin ?? wear) !== undefined
		? undefined
		: QUALITY_NAMES[quality];
}

/**
 * The name TF2 gives an item with these attributes, as in "Strange
 * Professional Killstreak Australium Rocket Launcher", "Burning Flames Team
 * Captain" or "Hot Night Owl Scattergun (Factory New)". Unique is never
 * written, and an unusual effect takes the place of the word Unusual. A war
 * paint's own name holds its skin, so it is given no `skinName`.
 */
export function specDisplayName(
	spec: ItemSpec,
	baseName: string,
	effectName?: string,
	skinName?: string
): string {
	const effect = EFFECT_QUALITIES.has(spec.quality) ? effectName : undefined;
	const words = [
		spec.elevatedStrange && spec.quality !== "strange"
			? QUALITY_NAMES.strange
			: undefined,
		qualityWord(spec, effect),
		effect,
		spec.festivized ? "Festivized" : undefined,
		spec.killstreak ? KILLSTREAK_NAMES[spec.killstreak] : undefined,
		spec.australium ? "Australium" : undefined,
		skinName,
	].filter(Boolean);
	const base = words.length > 0 ? baseName.replace(LEADING_THE, "") : baseName;
	const name = [...words, base].join(" ");
	return spec.wear ? `${name} (${WEAR_NAMES[spec.wear]})` : name;
}
