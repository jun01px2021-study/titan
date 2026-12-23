// The hex colours a player types into a colour setting: RRGGBB, or RRGGBBAA
// where the setting has an opacity.
const HEX = /^[0-9a-f]{6}$/i;
const HEX_ALPHA = /^[0-9a-f]{6}([0-9a-f]{2})?$/i;

/** A complete colour, or none. With `alpha` it may end in an opacity (RRGGBBAA). */
export const isColour = (value: string, alpha = false): boolean =>
	value === "" || (alpha ? HEX_ALPHA : HEX).test(value);

/** The opacity of RRGGBBAA in percent; RRGGBB is opaque. */
export const opacityOf = (value: string): number =>
	value.length === 8 && HEX_ALPHA.test(value)
		? Math.round((Number.parseInt(value.slice(6), 16) / 255) * 100)
		: 100;

/** RRGGBB with an opacity in percent: RRGGBBAA, or RRGGBB when opaque. */
export const withOpacity = (value: string, percent: number): string => {
	const rgb = value.slice(0, 6);
	if (percent >= 100) {
		return rgb;
	}
	const byte = Math.round((Math.max(0, percent) / 100) * 255);
	return `${rgb}${byte.toString(16).padStart(2, "0").toUpperCase()}`;
};

/** A colour for `style`; nothing while there is none or it is half typed. */
export const colourStyle = (value: string) =>
	HEX.test(value) ? { color: `#${value}` } : undefined;
