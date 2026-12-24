// Profile themes (#1616): one item that restyles the whole profile. A theme
// brings its own page scene and colours, and one matching piece for the kinds
// in THEME_COVERS. Those pieces belong to the theme: they have no catalogue
// entry, are never owned or equipped alone, and go when the theme goes.
//
// The art is in apps/web/public/themes/<slug>, drawn for titan.tf; the colours
// and the motion are in apps/web/src/flair-themes.css. A new theme is one
// entry here, its store id in ./site-items, its art and its colours.
import { type FlairItem, type FlairKind, flairItem } from "./flair-item";

/** The themes, in the order the shop and the Loadout list them. */
export const THEME_FLAIR: readonly FlairItem[] = [
	flairItem(
		"theme",
		"theme-badlands",
		"Final Delivery",
		"The bomb rolls through the canyon to its last stop. Red rock, a timber trestle and a frame of railway track.",
		{ quality: "Uncommon" }
	),
	flairItem(
		"theme",
		"theme-blueprint",
		"Drawing Board",
		"The Engineer's own sheet: a Sentry Gun, a Dispenser and a Teleporter in white ink, with a warning about Spies.",
		{ quality: "Uncommon" }
	),
	flairItem(
		"theme",
		"theme-coldfront",
		"Coldfront Lodge",
		"A red log cabin under the mountains. Snow falls all day, and at night the aurora comes out.",
		{ animated: true, quality: "Rare" }
	),
	flairItem(
		"theme",
		"theme-mvm",
		"Mann Up",
		"Gray Mann's robots reach the gate. Searchlights sweep, sparks rise and every eye glows blue.",
		{ animated: true, quality: "Epic" }
	),
	flairItem(
		"theme",
		"theme-halloween",
		"Monoculus Moon",
		"The moon over the haunted manor is looking back at you. Ghosts float, fog drifts and the thorns hold a lantern.",
		{ animated: true, quality: "Epic" }
	),
	flairItem(
		"theme",
		"theme-vault",
		"Australium Vault",
		"A vault door of solid Australium with the ringed planet on its lock. The gold never stops glinting.",
		{ animated: true, quality: "Legendary" }
	),
	flairItem(
		"theme",
		"theme-titan",
		"Saturnrise",
		"The view from Titan, the moon this place is named after. A rocket jumper hangs in the haze while Saturn comes up.",
		{ animated: true, quality: "Legendary" }
	),
	flairItem(
		"theme",
		"theme-midnight",
		"Midnight Over Upward",
		"The tower clock strikes twelve and the whole valley lights up. Fireworks burst behind the mine, string lights glow and the scene moves with you.",
		{ animated: true, quality: "Mythic" }
	),
	flairItem(
		"theme",
		"theme-doomsday",
		"Doomsday Launch",
		"The rocket stands on its pad in the steam and the warning lights turn red. Then the engine lights up the desert and it goes up through the clouds.",
		{ animated: true, quality: "Mythic" }
	),
];

/** The kinds a theme dresses. A hat and a medal stay the player's own. */
export const THEME_COVERS = [
	"frame",
	"backdrop",
	"nameplate",
	"effect",
	"banner",
	"nameStyle",
] as const satisfies readonly FlairKind[];
export type ThemeCover = (typeof THEME_COVERS)[number];

export const isThemeCover = (kind: string): kind is ThemeCover =>
	THEME_COVERS.some((cover) => cover === kind);

/**
 * Start of a matching piece's id, as in the catalogue ("plate-dusk"). The
 * effect has none: a theme's effect is the moving part of its own scene.
 */
const PIECE_PREFIX: Record<Exclude<ThemeCover, "effect">, string> = {
	backdrop: "backdrop",
	banner: "banner",
	frame: "frame",
	nameStyle: "name",
	nameplate: "plate",
};

/**
 * The matching piece a theme brings for `kind`: `theme-titan` has the frame
 * `frame-theme-titan`. Undefined for a kind it has no piece for.
 */
export const themePieceId = (
	themeId: string,
	kind: FlairKind
): string | undefined =>
	isThemeCover(kind) && kind !== "effect"
		? `${PIECE_PREFIX[kind]}-${themeId}`
		: undefined;

/**
 * The theme a matching piece belongs to, or undefined when `pieceId` is not
 * the piece of a known theme for `kind`.
 */
export const themeOfPiece = (
	pieceId: string,
	kind: FlairKind
): FlairItem | undefined =>
	THEME_FLAIR.find((theme) => themePieceId(theme.id, kind) === pieceId);
