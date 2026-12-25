/**
 * The Item Designer (`/workshop/designer`): the registry of the items a
 * player can make on the site, their limits, and how the game stores each
 * one. Shared by the web designer, the upload and submission routes and the
 * docs. No zod: client components read it as plain data.
 *
 * How the game reads these items (plugins `titan-chat`, `titan-effects`):
 * the store item's `function` holds a hex colour (Name Tag, Chat Dye),
 * `red,blu` hexes (Name Dye), a sound file's base name (the sound kinds) or
 * `<sound>,<loop seconds>` (the looped music). Sounds are MP3 files at
 * `Titan2.1/Content/Items/<slot>/<function>.mp3` in the content pack. The
 * text item types use `#RRGGBB|<text>` (`./item-effects`), titles and Paint
 * Cans a hex colour or a gradient spec (`./title-gradient`), a Death Ragdoll
 * the name of its look (`./death-ragdolls`). A look for the website is
 * `Site_Flair:<its id>` (`./site-items`), and the id is the whole design
 * (`./flair-piece`): the game never reads it. A Trail is the path of its
 * material and an Emote the name of it (`./workshop-picture-kinds`); a Badge
 * has no function.
 *
 * The kinds themselves are in `./workshop-designer-kinds`, name tag text in
 * `./workshop-tags`, the text kinds' rules in `./workshop-text`, the titles'
 * in `./workshop-titles`, the wire types in `./workshop-designs`. Which item
 * types have a designer at all is in `./item-types`.
 */
import { pieceRef } from "./flair-piece-id";
import { composeEffectFunction } from "./item-effect-functions";
import {
	SITE_ITEM_TYPE,
	siteItemFunction,
	siteItemOfFunction,
} from "./site-items";
import {
	DESIGNER_KINDS,
	type DesignerKind,
	type DesignerKindId,
} from "./workshop-designer-kinds";
import { pictureFunction } from "./workshop-picture-kinds";

export {
	DESIGNER_KIND_IDS,
	DESIGNER_KINDS,
	type DesignerKind,
	type DesignerKindId,
	type DesignerNeeds,
} from "./workshop-designer-kinds";
export {
	DESIGN_PICTURE_ID,
	DESIGN_PICTURE_MAX,
	DESIGN_PICTURE_MIN,
	gamePictureFiles,
} from "./workshop-picture-kinds";

const KIND_BY_ID = new Map(DESIGNER_KINDS.map((k) => [k.id, k]));
const KIND_BY_ITEM_TYPE = new Map(DESIGNER_KINDS.map((k) => [k.itemType, k]));
const KIND_BY_PIECE = new Map(
	DESIGNER_KINDS.flatMap((k) => (k.piece ? [[k.piece, k] as const] : []))
);

export const isDesignerKindId = (value: unknown): value is DesignerKindId =>
	typeof value === "string" && KIND_BY_ID.has(value as DesignerKindId);

/** The kind with this id (throws on an unknown id: callers validate first). */
export function designerKind(id: DesignerKindId): DesignerKind {
	const kind = KIND_BY_ID.get(id);
	if (!kind) {
		throw new Error(`Unknown designer kind "${id}"`);
	}
	return kind;
}

/**
 * The kind a workshop item type belongs to, or null ("Others", weapons…). A
 * nameplate, frame or name style shares its type with the looks of the normal
 * form: only its `function` says that it is designed, and as what.
 */
export const designerKindForItemType = (
	itemType: string,
	itemFunction?: string | null
): DesignerKind | null => {
	if (itemType !== SITE_ITEM_TYPE) {
		return KIND_BY_ITEM_TYPE.get(itemType) ?? null;
	}
	const piece = pieceRef(siteItemOfFunction(itemFunction)?.id);
	return piece ? (KIND_BY_PIECE.get(piece.kind) ?? null) : null;
};

export const isSoundKind = (kind: DesignerKind): boolean =>
	kind.needs === "sound";

/** The kinds that are one line of text and a colour (the game's text items). */
export const isTextKind = (kind: DesignerKind): boolean =>
	kind.needs === "text";

/** A Title or a Building Title: words with a colour or a gradient. */
export const isTitleKind = (kind: DesignerKind): boolean =>
	kind.needs === "title";

/** A Paint Can: a colour or a gradient, on a can instead of on words. */
export const isPaintKind = (kind: DesignerKind): boolean =>
	kind.needs === "paint";

/** A Death Ragdoll: one of the looks the game can give a dead body. */
export const isRagdollKind = (kind: DesignerKind): boolean =>
	kind.needs === "ragdoll";

/** A nameplate, an avatar frame or a name style, worn on the website. */
export const isLookKind = (kind: DesignerKind): boolean =>
	kind.needs === "piece";

/** A Trail, an Emote or a Badge: one picture the player made. */
export const isPictureKind = (kind: DesignerKind): boolean =>
	kind.needs === "picture";

/**
 * The kinds that exist only as designs: the normal form cannot make one (it
 * would skip the kind's rules).
 */
export const needsDesign = (kind: DesignerKind): boolean =>
	isTextKind(kind) ||
	isTitleKind(kind) ||
	isPaintKind(kind) ||
	isRagdollKind(kind) ||
	isLookKind(kind) ||
	isPictureKind(kind);

/* --------------------------------- sounds --------------------------------- */

/** TF2 plays 44.1, 22.05 and 11.025 kHz only (a 48 kHz file is silent). */
export const SOUND_RATE_SHORT = 44_100;
export const SOUND_RATE_LONG = 22_050;
export const SOUND_RATES = [SOUND_RATE_SHORT, SOUND_RATE_LONG] as const;
/** Clips up to this long are written at 44.1 kHz, longer ones at 22.05 kHz. */
export const SOUND_SHORT_MAX_SECONDS = 10;
/** Shortest window the designer lets a player cut. */
export const SOUND_MIN_SECONDS = 0.3;
/** Longest clip of any kind. */
export const SOUND_MAX_SECONDS = Math.max(
	...DESIGNER_KINDS.map((k) => k.maxSeconds ?? 0)
);
/** Slack the upload validator allows over a maximum (rounding of a cut). */
export const SOUND_TOLERANCE_MS = 50;

/** Sample rate the designer writes a clip of `seconds` at. */
export const outputSampleRate = (seconds: number): number =>
	seconds <= SOUND_SHORT_MAX_SECONDS ? SOUND_RATE_SHORT : SOUND_RATE_LONG;

/** Largest audio file a player may choose to cut from (checked in the browser). */
export const SOURCE_FILE_MAX_BYTES = 30 * 1024 * 1024;

/** `POST /api/workshop/uploads/audio`: the cut WAV, at most this many bytes. */
export const AUDIO_UPLOAD_MAX_BYTES = 1536 * 1024;
/** Body limit of the upload route: the WAV plus the multipart envelope. */
export const AUDIO_UPLOAD_BODY_LIMIT = AUDIO_UPLOAD_MAX_BYTES + 64 * 1024;
export const AUDIO_UPLOAD_PATH = "/api/workshop/uploads/audio";
/** Uploads a player may send per hour. */
export const AUDIO_UPLOADS_PER_HOUR = 10;
/** Uploads a player may hold that no submission uses yet (the oldest goes). */
export const UNATTACHED_UPLOAD_CAP = 5;
/** An upload no submission uses is deleted after this many hours. */
export const UNATTACHED_UPLOAD_TTL_HOURS = 24;

/** The `#` in front of a colour. */
const LEADING_HASH = /^#/;
const NOT_SAFE = /[^A-Za-z0-9]+/g;
const EDGE_UNDERSCORES = /^_+|_+$/g;
const COMBINING_MARKS = /\p{M}/gu;

/**
 * File name (and store item `function`) of an accepted sound, and of the
 * sprite of a Trail or an Emote: letters, digits and `_` only, at most 64 characters (`Voice_IsSafeName` in
 * titan-effects). The `ws_` prefix keeps it from reading as a number: the
 * taunt code treats the numbers 1425 to 1427 as the old disco items.
 */
export function soundFunctionName(itemName: string, uploadId: string): string {
	const slug = itemName
		.normalize("NFKD")
		.replace(COMBINING_MARKS, "")
		.replace(NOT_SAFE, "_")
		.replace(EDGE_UNDERSCORES, "")
		.toLowerCase()
		.slice(0, 40)
		.replace(EDGE_UNDERSCORES, "");
	const suffix = uploadId.replace(NOT_SAFE, "").slice(-6).toLowerCase();
	return slug ? `ws_${slug}_${suffix}` : `ws_${suffix}`;
}

/** Loop seconds of looped music: the clip's length, two decimals. */
export const loopSeconds = (durationMs: number): string =>
	(durationMs / 1000).toFixed(2);

/** Where staff put an accepted sound in the content pack. */
export function gameSoundFile(
	kind: DesignerKind,
	soundName: string
): { fileName: string; folder: string } {
	return {
		fileName: `${soundName}.mp3`,
		folder: `Titan2.1/Content/Items/${kind.slot ?? ""}/`,
	};
}

/* ------------------------------- the design ------------------------------- */

/** What a design holds for the game, per kind (unused parts stay empty). */
export interface DesignValues {
	/** The one colour of a Name Tag, a Chat Dye, a text kind, a title or a paint. */
	color?: string;
	/** Length of the attached sound. */
	durationMs?: number;
	dyeBlu?: string;
	dyeRed?: string;
	/** A Title's or a Paint Can's gradient spec (./title-gradient), instead of one colour. */
	gradient?: string;
	/**
	 * The look of a Death Ragdoll (a key of DEATH_RAGDOLL_LOOKS), or the Flair
	 * id of a designed look ("plate-made:1...").
	 */
	look?: string;
	/** File name of the attached sound or of the picture's sprite, without its ending. */
	soundName?: string;
	/** The line of a text kind (a template keeps its `{name}`). */
	text?: string;
}

/**
 * The store item's `function` for a design, as the accepted item gets it.
 * - Name Tag, Chat Dye: `<hex>`.
 * - Name Dye: `<red>,<blu>`: the game reads RED first
 *   (`titan-chat/cache.sp`). The workshop wrote `blu,red` until 1 Dec 2026.
 * - The text kinds: the game's `#RRGGBB|<text>` (upper-case colour;
 *   split at the first `|`, so a Prefix Divider may itself be a `|`).
 * - Titles and Paint Cans: `RRGGBB`, or a gradient spec.
 * - Death Ragdoll: the name of its look.
 * - Nameplate, frame, name style: `Site_Flair:<the design's id>`.
 * - Trail: the path of its material; Emote: the name of it; Badge: nothing.
 * - Sounds: `<sound>`; looped music: `<sound>,<loop seconds>`.
 */
export function designFunction(kind: DesignerKind, d: DesignValues): string {
	switch (kind.needs) {
		case "tag":
		case "color":
			return d.color ?? "";
		case "team-colors":
			return `${d.dyeRed ?? ""},${d.dyeBlu ?? ""}`;
		case "text":
			return composeEffectFunction({
				color: d.color
					? `#${d.color.replace(LEADING_HASH, "").toUpperCase()}`
					: "",
				text: d.text ?? "",
			});
		case "title":
		case "paint":
			return (
				d.gradient || (d.color ?? "").replace(LEADING_HASH, "").toUpperCase()
			);
		case "ragdoll":
			return d.look ?? "";
		case "piece":
			return d.look ? siteItemFunction({ id: d.look, source: "flair" }) : "";
		case "picture":
			return pictureFunction(kind.picture, d.soundName ?? "");
		default: {
			if (!d.soundName) {
				return "";
			}
			return kind.loop
				? `${d.soundName},${loopSeconds(d.durationMs ?? 0)}`
				: d.soundName;
		}
	}
}
