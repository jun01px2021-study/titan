/**
 * The Item Designer's kinds that are one picture (#1630): a Trail, an Emote and
 * a Badge. Players make the picture on the site and it goes up like every other
 * picture (`./media-uploads`). A Trail and an Emote also need game files: the
 * server writes them from the same picture when the item is accepted
 * (apps/server services/workshop/publish). A Badge is worn on the website, so
 * its picture is the whole item.
 *
 * `./workshop-designer` re-exports this next to the other kinds. No zod: client
 * components read it as plain data.
 */
import type { DesignerKind } from "./workshop-designer-kinds";

/** How a kind uses its picture. */
export interface DesignerPicture {
	/** Folder of its game files, relative to tf/; null when it needs none. */
	folder: string | null;
	/**
	 * What the store item's `function` holds: the whole path of the `.vmt`
	 * (Trail), its name (Emote), or nothing (Badge).
	 */
	reads: "name" | "nothing" | "path";
	/** Side in pixels of the square picture the designer makes. */
	size: number;
}

/** The server takes any square picture from this side to the largest one. */
export const DESIGN_PICTURE_MIN = 128;
export const DESIGN_PICTURE_MAX = 512;

/** The id of an uploaded picture: 32 hex digits. */
export const DESIGN_PICTURE_ID = /^[0-9a-f]{32}$/;

/** Where the game reads the sprites of its items. */
const SPRITES = "materials/Titan2/Content/Items/";

export const PICTURE_DESIGNER_KINDS: readonly DesignerKind[] = [
	{
		art: "picture",
		blurb: "The picture that follows you while you run.",
		game: `The function is the path of its material, "${SPRITES}trail/<name>.vmt". The site writes the material and its texture from the picture.`,
		id: "trail",
		itemType: "Trail",
		label: "Trail",
		needs: "picture",
		picture: { folder: `${SPRITES}trail/`, reads: "path", size: 256 },
		slot: 16,
	},
	{
		art: "picture",
		blurb: "A picture you show over your head with !em in game.",
		game: `The function is the name of its material in "${SPRITES}emote/". The site writes the material and its texture from the picture.`,
		id: "emote",
		itemType: "Emote",
		label: "Emote",
		needs: "picture",
		picture: { folder: `${SPRITES}emote/`, reads: "name", size: 256 },
		slot: 2,
	},
	{
		art: "picture",
		blurb: "A small picture you wear on your profile.",
		game: "Worn on the website, not in the game. It has no function and no files: its picture is the whole item.",
		id: "badge",
		itemType: "Badge",
		label: "Badge",
		needs: "picture",
		picture: { folder: null, reads: "nothing", size: 256 },
		slot: 10,
	},
];

/** The store item's `function` for a picture whose files are called `name`. */
export function pictureFunction(
	picture: DesignerPicture | undefined,
	name: string
): string {
	if (!(picture && name) || picture.reads === "nothing") {
		return "";
	}
	return picture.reads === "path" ? `${picture.folder}${name}.vmt` : name;
}

/** The game files made from an accepted picture; null for a kind without. */
export function gamePictureFiles(
	{ picture }: Pick<DesignerKind, "picture">,
	name: string
): { fileNames: [material: string, texture: string]; folder: string } | null {
	return picture?.folder && name
		? { fileNames: [`${name}.vmt`, `${name}.vtf`], folder: picture.folder }
		: null;
}
