// Titan+ customisation (§13): chat tag and colour (one for both teams, or one
// for each), join message, custom trail, target HUD colour and lost trails. The
// `plus` snapshot section, `plus.set` and `plus.lostTrails.copy`.
import { z } from "zod";

import { cleanString, keyedShape, SteamId64 } from "../../common";
import { defineEvent, defineSection } from "../../registry";
import {
	LOST_PRESET_ACTIONS,
	LOST_PRESET_NAME_MAX,
	LOST_PRESETS_MAX,
	LostPresetName,
} from "./lost-presets";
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

/** What stands after the level on the target HUD: a value of `HUD_STATUSES` in player-setting-types.ts (#372). */
const HudStatus = z.number().int().min(0).max(3);

/** A chat colour switched on (1) or off (0), a number as the plugins read it. */
const Switch = z.number().int().min(0).max(1);

const LostTrails = z.object(keyedShape(LOST_TRAIL_POINTS, z.string().max(64)));

/** A saved setup of the lost trails (#374). */
const LostPreset = z.object({
	name: z.string().max(LOST_PRESET_NAME_MAX * 2),
	trails: LostTrails,
});

export const PlusSectionSchema = z.object({
	/** Colour of the chat prefix; empty for its own (#373). */
	chatPrefixColor: z.string().max(6),
	/** Rainbow colours of the chat message, name and tag (#168). */
	chatRainbowMessage: Switch,
	chatRainbowName: Switch,
	chatRainbowTag: Switch,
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
	/** Presets of the lost trails, oldest first. */
	lostPresets: z.array(LostPreset).max(LOST_PRESETS_MAX),
	lostTrails: LostTrails,
	targetHudColor: z.string().max(8),
	targetHudStatus: HudStatus,
	trailColor: z.string().max(6),
	trailType: TrailType,
});
export type PlusSection = z.infer<typeof PlusSectionSchema>;

export const plusSection = defineSection({
	description:
		"Titan+ customisation: chat tag and colour (`customTitleRed`/`customTitleBlu` on that team, empty for the shared one), chat prefix colour, rainbow chat colours (`chatRainbow*`, 0 or 1), join message, custom trail type/colour, lost trails per attachment point and their saved presets, target HUD colour and status. Read by titan-chat (`plus.customTitle*`, `plus.joinMessage`) and titan-hud.",
	domain: "presentation-gamemodes",
	name: "plus",
	schema: PlusSectionSchema,
	visibility: "public",
});

export const PlusSetPayload = z.discriminatedUnion("field", [
	z.object({ field: z.literal("tag"), value: cleanString(PLUS_TAG_MAX) }),
	z.object({ field: z.literal("tagColor"), value: HexColor }),
	z.object({ field: z.literal("prefixColor"), value: HexColor }),
	z.object({ field: z.literal("rainbowTag"), value: Switch }),
	z.object({ field: z.literal("rainbowName"), value: Switch }),
	z.object({ field: z.literal("rainbowMessage"), value: Switch }),
	z.object({
		field: z.literal("trailType"),
		value: TrailType,
	}),
	z.object({ field: z.literal("trailColor"), value: HexColor }),
	z.object({ field: z.literal("hudColor"), value: HudColor }),
	z.object({ field: z.literal("hudStatus"), value: HudStatus }),
	z.object({
		field: z.literal("lostTrail"),
		/** `all` = the six particle points ("Apply To All"). */
		point: z.enum([...LOST_TRAIL_POINTS, "all"]),
		/** Particle name / special index, `Random` or "" (off). */
		value: z.string().max(64),
	}),
	z.object({
		action: z.enum(LOST_PRESET_ACTIONS),
		field: z.literal("lostPreset"),
		name: LostPresetName,
	}),
]);
export type PlusSetPayload = z.infer<typeof PlusSetPayload>;

export const plusSet = defineEvent({
	class: "settings",
	description:
		"Set one customisation (tag, tag colour, chat prefix colour, rainbow chat tag/name/message as 0 or 1, custom trail type/colour, target HUD colour and status, a lost trail) or save, load or delete a preset of the lost trails. Requires an active Titan+ (`PLUS_REQUIRED`), except for a lost trail that is an unusual hat effect, `Random` on a particle point or off, and for presets; text is cleaned, colours are hex, particles allow-listed. Per-key last-write-wins against `Profile.plusUpdatedAt`. A preset is a copy of the stored lost trails under a cleaned name: the same name replaces it, `PRESET_EMPTY` without any lost trail, `PRESETS_FULL` at the limit, `PRESET_NOT_FOUND` for an unknown name. Loading one without Titan+ leaves the points with a Titan+ effect as they are; `PLUS_REQUIRED` when the preset has no other effect.",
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
		"Copy the six particle lost trails of another player present on the same server (legacy menu `Copy`). Without Titan+ the points with an unusual taunt effect are left as they are; `PLUS_REQUIRED` when that is all six.",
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
