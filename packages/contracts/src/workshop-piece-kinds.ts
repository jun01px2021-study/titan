/**
 * The website looks of the Item Designer, as data: a nameplate, a frame and a
 * name style (`needs: "piece"`). `./workshop-designer-kinds` lists them with
 * the other kinds.
 */
import { SITE_ITEM_TYPE } from "./site-items";
import type { DesignerKind } from "./workshop-designer-kinds";

const PIECE_GAME =
	'Worn on the website, not in the game. The function is "Site_Flair:" and the design itself, so the item needs no files.';

export const PIECE_DESIGNER_KINDS: readonly DesignerKind[] = [
	{
		art: "site-look",
		blurb: "The strip behind your name in lists and chat, on the website.",
		game: PIECE_GAME,
		id: "nameplate",
		itemType: SITE_ITEM_TYPE,
		label: "Nameplate",
		needs: "piece",
		piece: "nameplate",
		slot: null,
	},
	{
		art: "site-look",
		blurb: "A frame around your avatar on the website.",
		game: PIECE_GAME,
		id: "avatar-frame",
		itemType: SITE_ITEM_TYPE,
		label: "Avatar Frame",
		needs: "piece",
		piece: "frame",
		slot: null,
	},
	{
		art: "site-look",
		blurb: "The font and colours of your name on the website.",
		game: PIECE_GAME,
		id: "name-style",
		itemType: SITE_ITEM_TYPE,
		label: "Name Style",
		needs: "piece",
		piece: "nameStyle",
		slot: null,
	},
];
