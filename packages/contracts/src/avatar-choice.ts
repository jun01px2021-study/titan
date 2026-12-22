/**
 * The player's avatar (`/api/core/avatar`, the Loadout's Avatar slot, #434):
 * their Steam picture (the default) or the titan 3D avatar, a picture of their
 * own in-game look on a backdrop ("loadout", #1335). A TF2 class portrait on a
 * TF2 paint ("class") is no longer offered but still shows. The server keeps
 * the choice on the profile and writes the picture it resolves to into the
 * profile's `avatar` (and the account's `image`), so every place that shows a
 * player's picture follows without knowing about the choice.
 *
 *   GET  /api/core/avatar   signed in   the choice and both pictures
 *   PUT  /api/core/avatar   signed in   choose { kind, ... }
 *
 * A class portrait is drawn by the server
 * (`GET /api/core/avatar/class/<class>/<paint>.png`). A "My loadout" picture
 * is drawn in the browser (WebGL), sent as a picture upload
 * (`/api/media/uploads`) and named here by its id.
 */
import { z } from "zod";

export const AVATAR_KINDS = ["steam", "class", "loadout"] as const;
export type AvatarKind = (typeof AVATAR_KINDS)[number];

/** The nine classes, in the game's order (as @hype/ui's TF_CLASSES). */
export const AVATAR_CLASSES = [
	"scout",
	"soldier",
	"pyro",
	"demoman",
	"heavy",
	"engineer",
	"medic",
	"sniper",
	"spy",
] as const;
export type AvatarClass = (typeof AVATAR_CLASSES)[number];

export interface AvatarPaint {
	/** The paint colour itself. */
	base: string;
	/** Darker rim of the backdrop. */
	edge: string;
	/** Lighter spot behind the head. */
	glow: string;
	id: string;
	/** Shadow side of the figure. */
	ink: string;
	/** Lit side of the figure. */
	lit: string;
	/** The paint can's name in TF2. */
	name: string;
}

/**
 * The TF2 paints a class portrait can wear: the same tones, in the same
 * order, as the placeholder avatars (@hype/ui CLASS_PAINTS; a web test keeps
 * the two equal).
 */
export const AVATAR_PAINTS = [
	{
		base: "#b8383b",
		edge: "#8c2d2e",
		glow: "#cd706a",
		id: "team-spirit-red",
		ink: "#3a1916",
		lit: "#5f2221",
		name: "Team Spirit (RED)",
	},
	{
		base: "#5885a2",
		edge: "#476578",
		glow: "#8aa6b2",
		id: "team-spirit-blu",
		ink: "#252a2c",
		lit: "#34454f",
		name: "Team Spirit (BLU)",
	},
	{
		base: "#e7b53b",
		edge: "#ae872e",
		glow: "#eec86a",
		id: "australium-gold",
		ink: "#453416",
		lit: "#755a21",
		name: "Australium Gold",
	},
	{
		base: "#cf7336",
		edge: "#9c582a",
		glow: "#dd9966",
		id: "mann-co-orange",
		ink: "#3f2614",
		lit: "#6a3d1e",
		name: "Mann Co. Orange",
	},
	{
		base: "#729e42",
		edge: "#597733",
		glow: "#9cb86e",
		id: "indubitably-green",
		ink: "#2b2f17",
		lit: "#405024",
		name: "Indubitably Green",
	},
	{
		base: "#7d4071",
		edge: "#613355",
		glow: "#a4768f",
		id: "deep-commitment-to-purple",
		ink: "#2d1b21",
		lit: "#452639",
		name: "A Deep Commitment to Purple",
	},
	{
		base: "#c5af91",
		edge: "#95836c",
		glow: "#d6c3a6",
		id: "peculiarly-drab-tincture",
		ink: "#3d3328",
		lit: "#655847",
		name: "Peculiarly Drab Tincture",
	},
	{
		base: "#a57545",
		edge: "#7e5935",
		glow: "#c09b71",
		id: "muskelmannbraun",
		ink: "#362618",
		lit: "#573d25",
		name: "Muskelmannbraun",
	},
] as const satisfies readonly AvatarPaint[];

export const AVATAR_PAINT_IDS = AVATAR_PAINTS.map((p) => p.id) as [
	(typeof AVATAR_PAINTS)[number]["id"],
	...(typeof AVATAR_PAINTS)[number]["id"][],
];
export type AvatarPaintId = (typeof AVATAR_PAINTS)[number]["id"];

/** The paint with this id, or undefined. */
export const avatarPaint = (id: string | null | undefined) =>
	AVATAR_PAINTS.find((p) => p.id === id);

/**
 * What can stand behind a titan 3D avatar: the wall of the look's team, the
 * player's accent colour as on the merc posters, or a TF2 paint.
 */
export const AVATAR_BACKDROP_IDS = [
	"team",
	"accent",
	...AVATAR_PAINT_IDS,
] as const;
export type AvatarBackdropId = (typeof AVATAR_BACKDROP_IDS)[number];

/** Site path of a class portrait (the server draws it, see the header). */
export const classPortraitPath = (
	tfClass: AvatarClass,
	paint: AvatarPaintId
): string => `/api/core/avatar/class/${tfClass}/${paint}.png`;

/** Width and height of a class portrait and of a titan 3D picture. */
export const AVATAR_PICTURE_SIZE = 512;
/** The smallest titan 3D picture the server takes. */
export const AVATAR_PICTURE_MIN = 128;

/** A picture upload's id (`MediaUpload.id`). */
const uploadId = z.string().regex(/^[0-9a-f]{32}$/u, "Not a picture id");

export const avatarChoiceBodySchema = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("steam") }),
	z.object({
		kind: z.literal("class"),
		paint: z.enum(AVATAR_PAINT_IDS),
		tfClass: z.enum(AVATAR_CLASSES),
	}),
	z.object({
		/** What the picture was drawn on, kept for the next change. */
		backdrop: z.enum(AVATAR_BACKDROP_IDS).default("team"),
		kind: z.literal("loadout"),
		tfClass: z.enum(AVATAR_CLASSES),
		/** The picture of the look, uploaded first. */
		upload: uploadId,
	}),
]);
export type AvatarChoiceBody = z.infer<typeof avatarChoiceBodySchema>;

export const avatarChoiceSchema = z.object({
	/** The picture every page shows now ("" for none: the silhouette). */
	avatar: z.string(),
	/** The titan 3D avatar's backdrop; null unless `kind` is "loadout". */
	backdrop: z.enum(AVATAR_BACKDROP_IDS).nullable(),
	kind: z.enum(AVATAR_KINDS),
	/** The portrait's paint; null unless `kind` is "class". */
	paint: z.enum(AVATAR_PAINT_IDS).nullable(),
	/** The player's Steam picture, kept while another one is shown. */
	steamAvatar: z.string(),
	/** The class of the portrait or the look; null for "steam". */
	tfClass: z.enum(AVATAR_CLASSES).nullable(),
});
export type AvatarChoice = z.infer<typeof avatarChoiceSchema>;

export const AVATAR_CHOICE_ERROR_CODES = {
	/** The upload is not the player's, was removed, or is not a still. */
	uploadNotFound: "AVATAR_UPLOAD_NOT_FOUND",
	/** The upload is not a square of at least AVATAR_PICTURE_MIN. */
	uploadShape: "AVATAR_UPLOAD_SHAPE",
} as const;
