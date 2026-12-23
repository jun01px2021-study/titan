// What a member's own theme (#1783) is made of, and which parts the player
// may use: a piece or a shop theme's scene only while they own the item it
// comes from. A theme's matching piece ("frame-theme-titan") comes with the
// theme.
import {
	THEME_COVERS,
	type ThemeCover,
	themeOfPiece,
} from "@hype/contracts/flair-catalog";
import type { ThemeLookPart } from "@hype/contracts/theme-designs";
import { plainScene, type ThemeLook } from "@hype/contracts/theme-look";

/** The item that gives a piece: itself, or the theme it belongs to. */
const itemOfPiece = (kind: ThemeCover, id: string): string =>
	themeOfPiece(id, kind)?.id ?? id;

/** Ids of every item a look draws from. */
export function itemsOfLook({ pieces, scene }: ThemeLook): string[] {
	const items = THEME_COVERS.flatMap((kind) => {
		const id = pieces[kind];
		return id ? [itemOfPiece(kind, id)] : [];
	});
	return scene.kind === "theme" ? [...items, scene.theme] : items;
}

/** `look` with only the parts whose item `owns` says the player has. */
export function keepOwned(
	look: ThemeLook,
	owns: (itemId: string) => boolean
): { dropped: ThemeLookPart[]; look: ThemeLook } {
	const dropped: ThemeLookPart[] = [];
	const pieces: ThemeLook["pieces"] = {};
	let { scene } = look;
	if (scene.kind === "theme" && !owns(scene.theme)) {
		dropped.push("scene");
		scene = plainScene(look);
	}
	for (const kind of THEME_COVERS) {
		const id = look.pieces[kind];
		if (id && owns(itemOfPiece(kind, id))) {
			pieces[kind] = id;
		} else if (id) {
			dropped.push(kind);
		}
	}
	return { dropped, look: { ...look, pieces, scene } };
}

/** The address of a look's own picture, if it has one. */
export const picturesOf = (look: ThemeLook | undefined): string[] =>
	look?.scene.kind === "picture" ? [look.scene.url] : [];
