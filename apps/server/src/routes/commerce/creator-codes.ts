// Creator codes (#538).
//
// Players, at /api/commerce:
// GET   /creator-code            whose code my purchases count for, and my own
// PUT   /creator-code { code }   name a creator, or nobody (null)
//
// Staff, at /api/commerce/admin/creator-codes:
// GET   /?q&page&limit                      admin: every code
// POST  / { code, steamId, percent, … }     root: make one
// PATCH /:id { percent, … , reason }        root: change its numbers
// PUT   /:id/disabled { disabled, reason }  admin: switch off or on
import {
	adminCreatorCodeSchema,
	adminCreatorCodesSchema,
	creatorCodeCreateSchema,
	creatorCodeDisabledSchema,
	creatorCodeEditSchema,
	creatorCodeListQuerySchema,
	creatorCodeSetSchema,
	myCreatorCodeSchema,
} from "@hype/contracts/creator-codes";
import { hubIdSchema } from "@hype/contracts/exchange-hub";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentUser,
	rateLimit,
	requireRole,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { staffActorOf } from "../../lib/staff-audit";
import {
	myCreatorCode,
	supportCreator,
} from "../../services/commerce/creator-codes";
import {
	createCreatorCode,
	editCreatorCode,
	listCreatorCodes,
	setCreatorCodeDisabled,
} from "../../services/commerce/creator-codes-admin";

const TAGS = ["commerce"];
const idParam = z.object({ id: hubIdSchema });
const NOT_FOUND = { code: "CREATOR_CODE_NOT_FOUND", status: 404 } as const;

export const creatorCodeRoutes = new Hono<AppEnv>()
	.get(
		"/creator-code",
		describe({
			response: myCreatorCodeSchema,
			summary: "The creator my purchases count for, and my own creator code",
			tags: TAGS,
		}),
		requireUser,
		async (c) => c.json(await myCreatorCode(currentUser(c).id))
	)
	.put(
		"/creator-code",
		describe({
			errors: [NOT_FOUND, { code: "OWN_CREATOR_CODE", status: 400 }],
			response: myCreatorCodeSchema,
			summary: "Name the creator my purchases count for, or nobody",
			tags: TAGS,
		}),
		requireUser,
		// Also stops guessing codes.
		rateLimit({ key: "commerce.creator-code", max: 10, windowMs: 60_000 }),
		validate("json", creatorCodeSetSchema),
		async (c) =>
			c.json(await supportCreator(currentUser(c).id, c.req.valid("json").code))
	);

export const creatorCodesAdminRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			response: adminCreatorCodesSchema,
			summary: "Creator codes with what each sold and paid",
			tags: TAGS,
		}),
		requireRole("admin"),
		validate("query", creatorCodeListQuerySchema),
		async (c) => c.json(await listCreatorCodes(c.req.valid("query")))
	)
	.post(
		"/",
		describe({
			errors: [
				{ code: "INVALID_STEAMID", status: 400 },
				{ code: "PROFILE_NOT_FOUND", status: 404 },
				{ code: "CREATOR_CODE_EXISTS", status: 409 },
			],
			response: adminCreatorCodeSchema,
			summary: "Make a creator code (root)",
			tags: TAGS,
		}),
		requireRole("root"),
		idempotent(),
		validate("json", creatorCodeCreateSchema),
		async (c) =>
			c.json(await createCreatorCode(c.req.valid("json"), staffActorOf(c)))
	)
	.patch(
		"/:id",
		describe({
			errors: [NOT_FOUND],
			response: adminCreatorCodeSchema,
			summary: "Change the percent and month limit of a creator code (root)",
			tags: TAGS,
		}),
		requireRole("root"),
		idempotent(),
		validate("param", idParam),
		validate("json", creatorCodeEditSchema),
		async (c) =>
			c.json(
				await editCreatorCode(
					c.req.valid("param").id,
					c.req.valid("json"),
					staffActorOf(c)
				)
			)
	)
	.put(
		"/:id/disabled",
		describe({
			errors: [NOT_FOUND],
			response: adminCreatorCodeSchema,
			summary: "Switch a creator code off or on (logged with the reason)",
			tags: TAGS,
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", idParam),
		validate("json", creatorCodeDisabledSchema),
		async (c) => {
			const { disabled, reason } = c.req.valid("json");
			return c.json(
				await setCreatorCodeDisabled(
					c.req.valid("param").id,
					disabled,
					reason,
					staffActorOf(c)
				)
			);
		}
	);
