// Titan+ customisation (§13): chat tag and colour (one for both teams, or one
// for each), join message, custom trail, target HUD colour and lost trails. The
// `plus` snapshot section, `plus.set` and `plus.lostTrails.copy`.
import { z } from "zod";

import { cleanString, keyedShape, SteamId64 } from "../../common";
import { defineEvent, defineSection } from "../../registry";
import { LOST_TRAIL_POINTS } from "./lost-trail-options";

/** Custom trail types (0 Disabled, 1 Solid, 2 Thick Outline, 3 Thin Outline). */
export const PLUS_TRAIL_TYPES = [0, 1, 2, 3] as const;

/** Plus tag length (legacy `sTag[64]`). */
export const PLUS_TAG_MAX = 63;

/** Join message length, as of a Join Message item (#375). */
export const PLUS_JOIN_MESSAGE_MAX = 64;

/** Hex colour as the legacy commands accepted it (no '#', 1–6 digits, "" resets). */
const HEX_RE = /^[0-9A-Fa-f]{0,6}$/;
const HASH_RE = /^#/;
export const HexColor = z
	.string()
	.max(7)
	.transform((s) => s.replace(HASH_RE, ""))
	.pipe(z.string().regex(HEX_RE, "Invalid hex colour"))
	.transform((s) => s.toUpperCase());

/** The target HUD colour: as `HexColor`, or RRGGBBAA with its opacity. */
const HEX_ALPHA_RE = /^([0-9A-Fa-f]{0,6}|[0-9A-Fa-f]{8})$/;
const HudColor = z
	.string()
	.max(9)
	.transform((s) => s.replace(HASH_RE, ""))
	.pipe(z.string().regex(HEX_ALPHA_RE, "Invalid hex colour"))
	.transform((s) => s.toUpperCase());

/** Custom trail type (one of `PLUS_TRAIL_TYPES`). */
const TrailType = z.number().int().min(0).max(3);

const LostTrails = z.object(keyedShape(LOST_TRAIL_POINTS, z.string().max(64)));

export const PlusSectionSchema = z.object({
	/** Colour of the chat prefix; empty for its own (#373). */
	chatPrefixColor: z.string().max(6),
	customTitle: z.string().max(PLUS_TAG_MAX),
	/** The tag on BLU; empty for `customTitle` (#369). */
	customTitleBlu: z.string().max(PLUS_TAG_MAX),
	customTitleBluColor: z.string().max(6),
	customTitleColor: z.string().max(6),
	/** The tag on RED; empty for `customTitle` (#369). */
	customTitleRed: z.string().max(PLUS_TAG_MAX),
	customTitleRedColor: z.string().max(6),
	/** Shown in chat when they join, with `{name}`; empty for none (#375). */
	joinMessage: z.string().max(PLUS_JOIN_MESSAGE_MAX),
	lostTrails: LostTrails,
	targetHudColor: z.string().max(8),
	trailColor: z.string().max(6),
	trailType: TrailType,
});
export type PlusSection = z.infer<typeof PlusSectionSchema>;

export const plusSection = defineSection({
	description:
		"Titan+ customisation: chat tag and colour (`customTitleRed`/`customTitleBlu` on that team, empty for the shared one), chat prefix colour, join message, custom trail type/colour, lost trails per attachment point, target HUD colour. Read by titan-chat (`plus.customTitle*`, `plus.joinMessage`) and titan-hud.",
	domain: "presentation-gamemodes",
	name: "plus",
	schema: PlusSectionSchema,
	visibility: "public",
});

export const PlusSetPayload = z.discriminatedUnion("field", [
	z.object({ field: z.literal("tag"), value: cleanString(PLUS_TAG_MAX) }),
	z.object({ field: z.literal("tagColor"), value: HexColor }),
	z.object({ field: z.literal("prefixColor"), value: HexColor }),
	z.object({
		field: z.literal("trailType"),
		value: TrailType,
	}),
	z.object({ field: z.literal("trailColor"), value: HexColor }),
	z.object({ field: z.literal("hudColor"), value: HudColor }),
	z.object({
		field: z.literal("lostTrail"),
		/** `all` = the five particle points ("Apply To All"). */
		point: z.enum([...LOST_TRAIL_POINTS, "all"]),
		/** Particle name / special index, `Random` or "" (off). */
		value: z.string().max(64),
	}),
]);
export type PlusSetPayload = z.infer<typeof PlusSetPayload>;

export const plusSet = defineEvent({
	class: "settings",
	description:
		"Set one customisation (tag, tag colour, chat prefix colour, custom trail type/colour, target HUD colour, a lost trail). Requires an active Titan+ (`PLUS_REQUIRED`), except for a lost trail that is an unusual hat effect, `Random` on a particle point or off; text is cleaned, colours are hex, particles allow-listed. Per-key last-write-wins against `Profile.plusUpdatedAt`.",
	domain: "presentation-gamemodes",
	emitters: ["titan-plus"],
	limits: { perPlayerPerMinute: 30 },
	payload: PlusSetPayload,
	result: z.object({
		applied: z.array(z.string()),
		ignored: z.array(z.string()),
	}),
	type: "plus.set",
});

export const plusLostTrailsCopy = defineEvent({
	class: "settings",
	description:
		"Copy the five particle lost trails of another player present on the same server (legacy menu `Copy`). Without Titan+ the points with an unusual taunt effect are left as they are; `PLUS_REQUIRED` when that is all five.",
	domain: "presentation-gamemodes",
	emitters: ["titan-plus"],
	limits: { perPlayerPerMinute: 6 },
	payload: z.object({ fromSteamId: SteamId64 }),
	referencedPlayers: (p) => [p.fromSteamId],
	result: z.object({
		applied: z.array(z.string()),
		lostTrails: LostTrails,
	}),
	type: "plus.lostTrails.copy",
});
