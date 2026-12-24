// Work package: flair. The profile themes a Titan+ member designs (#1783),
// mounted at /api/flair/designs by ./flair.ts. Bodies and the list of paths:
// @hype/contracts/theme-designs. Pictures are uploaded with
// POST /api/media/uploads first; a look names one by its id.
import {
	THEME_DESIGN_ERROR_CODES as CODES,
	themeDesignBodySchema,
	themeDesignDeletedSchema,
	themeDesignSavedSchema,
	themeDesignSchema,
	themeDesignsSchema,
	themeDesignWearSchema,
	themeDesignWornSchema,
} from "@hype/contracts/theme-designs";
import { type Context, Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentProfile,
	objectId,
	rateLimit,
	requireUser,
	validate,
} from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import {
	createDesign,
	type DesignOwner,
	deleteDesign,
	discardDraft,
	listDesigns,
	saveDesign,
	saveDraft,
	wearDesign,
} from "../services/flair/own-theme/designs";

const MINUTE_MS = 60_000;
const tags = ["flair"];

const readLimit = rateLimit({
	key: "flair.designs.read",
	max: 60,
	store: "memory",
	windowMs: MINUTE_MS,
});

// Drafts are kept while the member works, so this allows two a second.
const draftLimit = rateLimit({
	key: "flair.designs.draft",
	max: 120,
	store: "memory",
	windowMs: MINUTE_MS,
});

const writeLimit = rateLimit({
	key: "flair.designs.write",
	max: 30,
	store: "memory",
	windowMs: MINUTE_MS,
});

const designParam = z.object({ id: objectId });

const NOT_FOUND = { code: CODES.notFound, status: 404 } as const;
const UNSAVED = { code: CODES.unsaved, status: 409 } as const;
const PLUS = { code: CODES.plusRequired, status: 403 } as const;
const PICTURE = [
	{ code: CODES.pictureTooSmall, status: 400 },
	{ code: CODES.pictureNotFound, status: 404 },
] as const;

const ownerOf = (c: Context<AppEnv>): DesignOwner => {
	const { plusUntil, steamId, userId } = currentProfile(c);
	return { plusUntil, steamId, userId };
};

export const flairDesignRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			response: themeDesignsSchema,
			summary: "Your own profile themes, with their drafts",
			tags,
		}),
		requireUser,
		readLimit,
		async (c) => c.json(await listDesigns(ownerOf(c)))
	)
	.post(
		"/",
		describe({
			description:
				"The new design is a draft until it is saved. A member keeps up to 5.",
			errors: [PLUS, ...PICTURE, { code: CODES.limit, status: 409 }],
			response: themeDesignSchema,
			status: 201,
			summary: "Start a profile theme of your own (Titan+)",
			tags,
		}),
		requireUser,
		writeLimit,
		idempotent(),
		validate("json", themeDesignBodySchema),
		async (c) =>
			c.json(await createDesign(ownerOf(c), c.req.valid("json")), 201)
	)
	.put(
		"/:id/draft",
		describe({
			errors: [PLUS, ...PICTURE, NOT_FOUND],
			response: themeDesignSchema,
			summary: "Keep the changes to a design without saving it (Titan+)",
			tags,
		}),
		requireUser,
		draftLimit,
		validate("param", designParam),
		validate("json", themeDesignBodySchema),
		async (c) =>
			c.json(
				await saveDraft(
					ownerOf(c),
					c.req.valid("param").id,
					c.req.valid("json")
				)
			)
	)
	.delete(
		"/:id/draft",
		describe({
			errors: [NOT_FOUND, UNSAVED],
			response: themeDesignSchema,
			summary: "Drop the draft and go back to the saved design",
			tags,
		}),
		requireUser,
		writeLimit,
		validate("param", designParam),
		async (c) => c.json(await discardDraft(ownerOf(c), c.req.valid("param").id))
	)
	.post(
		"/:id/save",
		describe({
			description:
				"Colours that make text hard to read are corrected, and pieces the member does not own are left out; the answer names both. A worn design changes for everyone at once.",
			errors: [PLUS, ...PICTURE, NOT_FOUND],
			response: themeDesignSavedSchema,
			summary: "Save a design (Titan+)",
			tags,
		}),
		requireUser,
		writeLimit,
		validate("param", designParam),
		validate("json", themeDesignBodySchema),
		async (c) =>
			c.json(
				await saveDesign(
					ownerOf(c),
					c.req.valid("param").id,
					c.req.valid("json")
				)
			)
	)
	.post(
		"/:id/wear",
		describe({
			description:
				'`places` says where: "profile" for the page everyone sees, "site" for the whole website, which only the member sees. A place left out keeps what is worn there; without a body it is the profile. PUT /api/flair/equip with kind "theme" (profile) or "siteTheme" (website) and itemId null takes it off.',
			errors: [PLUS, NOT_FOUND, UNSAVED],
			response: themeDesignWornSchema,
			summary: "Wear a saved design (Titan+)",
			tags,
		}),
		requireUser,
		writeLimit,
		validate("param", designParam),
		validate("json", themeDesignWearSchema),
		async (c) =>
			c.json(
				await wearDesign(
					ownerOf(c),
					c.req.valid("param").id,
					c.req.valid("json").places
				)
			)
	)
	.delete(
		"/:id",
		describe({
			errors: [NOT_FOUND],
			response: themeDesignDeletedSchema,
			summary: "Delete a design, and take it off when it is worn",
			tags,
		}),
		requireUser,
		writeLimit,
		validate("param", designParam),
		async (c) => {
			await deleteDesign(ownerOf(c), c.req.valid("param").id);
			return c.json({ deleted: true as const });
		}
	);
