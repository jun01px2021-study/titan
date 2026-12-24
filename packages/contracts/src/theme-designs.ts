/**
 * A Titan+ member's saved themes (#1783), `/api/flair/designs`:
 *
 *   GET    /             the designs, the limit, which one is worn
 *   POST   /             a new design, kept as a draft           Titan+
 *   PUT    /:id/draft    keep the draft while the member works   Titan+
 *   DELETE /:id/draft    back to the saved design
 *   POST   /:id/save     save; a worn design changes at once     Titan+
 *   POST   /:id/wear     wear it: profile, website or both       Titan+
 *   DELETE /:id          delete the design
 *
 * Each place holds one design, and they may differ (#1947). Taking one off is
 * `PUT /api/flair/equip { kind, itemId: null }` with kind "theme" for the
 * profile or "siteTheme" for the website, as for any theme. When Titan+ ends
 * the designs stay and the worn ones stop showing; they are back on renewal.
 */
import { z } from "zod";

import { flairLoadoutSchema } from "./flair";
import { THEME_COVERS } from "./flair-catalog";
import { THEME_COLOUR_KEYS } from "./theme-look";
import { themeLookInputSchema, themeLookSchema } from "./theme-look-schemas";

/** Designs one member may keep. */
export const THEME_DESIGN_MAX = 5;
export const THEME_DESIGN_NAME_MAX = 40;

export const THEME_DESIGN_ERROR_CODES = {
	/** Already THEME_DESIGN_MAX designs. */
	limit: "THEME_DESIGN_LIMIT",
	notFound: "THEME_DESIGN_NOT_FOUND",
	/** No such picture among the member's own uploads, or it moves. */
	pictureNotFound: "THEME_PICTURE_NOT_FOUND",
	pictureTooSmall: "THEME_PICTURE_TOO_SMALL",
	plusRequired: "PLUS_REQUIRED",
	/** A draft that was never saved cannot be worn or taken back. */
	unsaved: "THEME_DESIGN_UNSAVED",
} as const;

export const themeDesignSchema = z.object({
	/** Changes not saved yet; null when there are none. */
	draft: themeLookSchema.nullable(),
	id: z.string(),
	/** The saved design; null until the first save. */
	look: themeLookSchema.nullable(),
	name: z.string(),
	savedAt: z.string().nullable(),
	updatedAt: z.string(),
});
export type ThemeDesign = z.infer<typeof themeDesignSchema>;

export const themeDesignsSchema = z.object({
	designs: z.array(themeDesignSchema),
	limit: z.number(),
	/** False: the designs are kept, but cannot be changed or worn. */
	plus: z.boolean(),
	/** Id of the design in the theme slot, also while Titan+ is off. */
	worn: z.string().nullable(),
	/** The same for the site theme slot: the design on the whole website. */
	wornSite: z.string().nullable(),
});
export type ThemeDesigns = z.infer<typeof themeDesignsSchema>;

/** Body of a new design, a draft and a save: the whole look every time. */
export const themeDesignBodySchema = z.object({
	look: themeLookInputSchema,
	name: z.string().trim().min(1).max(THEME_DESIGN_NAME_MAX),
});
export type ThemeDesignBody = z.infer<typeof themeDesignBodySchema>;

/** Where a design can be worn (#1947). */
export const THEME_DESIGN_PLACES = ["profile", "site"] as const;
export type ThemeDesignPlace = (typeof THEME_DESIGN_PLACES)[number];

/**
 * Body of wearing a design. A place that is not named keeps what is worn there.
 * Without a body it is the profile, as before the website was a place.
 */
export const themeDesignWearSchema = z.object({
	places: z
		.array(z.enum(THEME_DESIGN_PLACES))
		.min(1)
		.max(THEME_DESIGN_PLACES.length)
		.default(["profile"]),
});

const fixedSchema = z.array(z.enum(THEME_COLOUR_KEYS));

/** Parts of a look the player does not own (any more). */
export const THEME_LOOK_PARTS = ["scene", ...THEME_COVERS] as const;
export type ThemeLookPart = (typeof THEME_LOOK_PARTS)[number];

export const themeDesignSavedSchema = z.object({
	design: themeDesignSchema,
	/** Parts left out, because the member does not own them. */
	dropped: z.array(z.enum(THEME_LOOK_PARTS)),
	/** Colours corrected so that text can be read. */
	fixes: z.object({ day: fixedSchema, night: fixedSchema }),
});
export type ThemeDesignSaved = z.infer<typeof themeDesignSavedSchema>;

export const themeDesignWornSchema = z.object({
	equipped: flairLoadoutSchema,
});

export const themeDesignDeletedSchema = z.object({ deleted: z.literal(true) });
