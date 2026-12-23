// Colours as missions write them (#1618): one number for an attribute, "R G B"
// for a rafmod key, "#rrggbb" for the colour picker.

import { numberOf } from "./numbers";

const WHITE = 0xff_ff_ff;
const GAP = /\s+/;

const hexOf = (value: number) =>
	`#${Math.min(Math.max(Math.trunc(value), 0), WHITE)
		.toString(16)
		.padStart(6, "0")}`;

const fromHex = (hex: string) => Number.parseInt(hex.slice(1, 7), 16) || 0;

/** "16711680" as "#ff0000"; white for what is not a number. */
export const hexColor = (value: string) => hexOf(numberOf(value) ?? WHITE);

/** "#ff0000" as "16711680". */
export const colorNumber = (hex: string) => `${fromHex(hex)}`;

/** "255 0 0" as "#ff0000". */
export function hexOfRgb(value: string): string {
	const [r = 255, g = 255, b = 255] = value
		.trim()
		.split(GAP)
		.map((part) => numberOf(part) ?? 0);
	return hexOf(r * 256 * 256 + g * 256 + b);
}

/** "#ff0000" as "255 0 0". */
export function rgbOfHex(hex: string): string {
	const value = fromHex(hex);
	return [value / 65_536, value / 256, value]
		.map((part) => Math.floor(part) % 256)
		.join(" ");
}
