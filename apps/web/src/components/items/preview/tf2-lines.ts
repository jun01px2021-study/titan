// What a TF2 item has on it (#1909), as the lines TF2 writes on its own card:
// the effect, the killstreak, the Halloween spells, the paint and the rest, in
// TF2's words, order and colours. Pure, like preview-data.

import type { PreviewLine } from "./preview-data";

/** How a TF2 item looks, every part by its name. A part it does not have is
 * left out. */
export interface Tf2Look {
	/** The name of its unusual effect. */
	effect?: string;
	festive?: boolean;
	killstreak?: boolean;
	/** The eye effect of a Professional killstreak. */
	killstreaker?: string;
	sheen?: string;
	/** Its weapon skin, with the wear: "Night Owl (Factory New)". */
	skin?: string;
	spells?: readonly string[];
	/** Counted from 1, as the picker does. */
	style?: number;
}

/** The paint on it, as 0xRRGGBB, and the paint can's name. */
export interface Tf2Paint {
	color: number;
	name: string | null;
}

export const paintHex = (color: number): string =>
	`#${color.toString(16).padStart(6, "0")}`;

function paintLines(paint: Tf2Paint | null | undefined): PreviewLine[] {
	if (!paint) {
		return [];
	}
	const swatch = paintHex(paint.color);
	return [
		{
			swatch,
			text: `Paint Color: ${paint.name ?? swatch.toUpperCase()}`,
			tone: "neutral",
		},
	];
}

/** The lines of the card, one for each part the item has. */
export function tf2Lines(
	look: Tf2Look = {},
	paint?: Tf2Paint | null
): PreviewLine[] {
	const line = (
		text: string | false | undefined,
		tone: PreviewLine["tone"]
	): PreviewLine[] => (text ? [{ text, tone }] : []);
	return [
		...line(look.effect && `Unusual Effect: ${look.effect}`, "unusual"),
		...line(look.killstreak && "Killstreaks Active", "positive"),
		...line(look.sheen && `Sheen: ${look.sheen}`, "positive"),
		...line(
			look.killstreaker && `Killstreaker: ${look.killstreaker}`,
			"positive"
		),
		...(look.spells ?? []).flatMap((spell) =>
			line(`Halloween: ${spell} (spell only active during event)`, "positive")
		),
		...line(look.festive && "Festivized", "positive"),
		...paintLines(paint),
		...line(look.skin && `Skin: ${look.skin}`, "neutral"),
		...line(look.style !== undefined && `Style: ${look.style}`, "neutral"),
	];
}
