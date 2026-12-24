// How a pet can look (#1608), apart from ./genes: the words of a pet are on
// every page with an item card, and need neither the species nor the rolling.

/** Tints, "RRGGBB"; the first is no tint. */
export const PET_COLOURS = [
	"",
	"FF6B6B",
	"FFA94D",
	"FFE066",
	"8CE99A",
	"63E6BE",
	"74C0FC",
	"9775FA",
	"F783AC",
	"C0A080",
	"808890",
	"F1F3F5",
] as const;

/** Particle systems of TF2's own unusual effects; the first is none. */
export const PET_EFFECTS = [
	"",
	"unusual_calmsnowfall_parent",
	"unusual_autumnbreeze_parent",
	"unusual_butterfly_parent_purple",
	"unusual_aurora_parent",
	"unusual_spaceorbit_parent",
	"unusual_pigeons_white_parent",
	"unusual_sizzling_parent",
	"unusual_icrown_parent_purple",
] as const;

/** Size in percent of the species' own `modelscale`. */
export const PET_SIZE_NORMAL = 100;
