// What a member's own theme (#1783) is made of, and which parts the player
// may use: a piece or a shop theme's scene only while they own the item it
// comes from. A theme's matching piece ("frame-theme-titan") is an item too
// (#1850), so it needs that item and not the theme.
import { THEME_COVERS } from "@hype/contracts/flair-catalog";
import type { ThemeLookPart } from "@hype/contracts/theme-designs";
import { plainScene, type ThemeLook } from "@hype/contracts/theme-look";

/** Ids of every item a look draws from. */
export function itemsOfLook({ pieces, scene }: ThemeLook): string[] {
	const items = THEME_COVERS.flatMap((kind) => {
		const id = pieces[kind];
		return id ? [id] : [];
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
		if (id && owns(id)) {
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
