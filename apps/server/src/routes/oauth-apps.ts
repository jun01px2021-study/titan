// Work package: oauth-apps
//
// Login with Titan (#539): the apps a player registers, and the apps a player
// shares with. Mounted at /api/oauth-apps. The protocol itself is Better
// Auth's, under /api/auth/oauth2 (packages/auth/src/plugins/login-with-titan.ts).
//
//   GET    /                        my apps
//   POST   /                        register one (answers its secret, shown once)
//   GET    /connected               apps I share with
//   DELETE /connected/:clientId     stop sharing with one
//   PATCH  /:clientId               name, website, redirect addresses
//   DELETE /:clientId               for good
//   POST   /:clientId/secret        a new secret (the old one stops at once)
//   GET    /:clientId/consent       what the consent page says about an app
//
// The secret answers are never stored for idempotent replay
// (`maxStoredBytes: 0`): a retry gets 409 instead of the secret again.
import {
	connectedAppListSchema,
	oauthAppCreateSchema,
	oauthAppListSchema,
	oauthAppSchema,
	oauthAppSecretSchema,
	oauthAppUpdateSchema,
	oauthConsentInfoSchema,
} from "@hype/contracts/oauth-apps";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentUser,
	rateLimit,
	requireUser,
	validate,
} from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import {
	createApp,
	deleteApp,
	listApps,
	rotateSecret,
	updateApp,
} from "../services/oauth-apps/apps";
import {
	connectedApps,
	consentInfo,
	disconnectApp,
} from "../services/oauth-apps/grants";

const readLimit = rateLimit({
	key: "oauth-apps.read",
	max: 120,
	store: "memory",
	windowMs: 60_000,
});

const writeLimit = rateLimit({
	key: "oauth-apps.write",
	max: 20,
	windowMs: 10 * 60_000,
});

const clientIdParam = z.object({ clientId: z.string().min(1).max(64) });

const okSchema = z.object({ ok: z.literal(true) });

const appNotFoundError = { code: "APP_NOT_FOUND", status: 404 } as const;
const nameError = { code: "NAME_NOT_ALLOWED", status: 400 } as const;

export const oauthAppsRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			response: oauthAppListSchema,
			summary: "The apps you registered for Login with Titan",
			tags: ["oauth-apps"],
		}),
		requireUser,
		readLimit,
		async (c) => c.json(await listApps(currentUser(c).id))
	)
	.post(
		"/",
		describe({
			description:
				"The answer holds the client secret once; only a hash is stored. A sign-in request must use one of `redirectUris` character for character.",
			errors: [nameError, { code: "TOO_MANY_APPS", status: 409 }],
			response: oauthAppSecretSchema,
			status: 201,
			summary: "Register an app",
			tags: ["oauth-apps"],
		}),
		requireUser,
		writeLimit,
		idempotent({ maxStoredBytes: 0 }),
		validate("json", oauthAppCreateSchema),
		async (c) =>
			c.json(await createApp(currentUser(c).id, c.req.valid("json")), 201)
	)
	.get(
		"/connected",
		describe({
			response: connectedAppListSchema,
			summary: "The apps you signed in to with Titan",
			tags: ["oauth-apps"],
		}),
		requireUser,
		readLimit,
		async (c) => c.json(await connectedApps(currentUser(c).id))
	)
	.delete(
		"/connected/:clientId",
		describe({
			description:
				"The app can read nothing about you from then on and has to ask again. It keeps what it already received.",
			errors: [{ code: "APP_NOT_CONNECTED", status: 404 }],
			response: okSchema,
			summary: "Stop sharing with an app",
			tags: ["oauth-apps"],
		}),
		requireUser,
		writeLimit,
		idempotent(),
		validate("param", clientIdParam),
		async (c) => {
			await disconnectApp(currentUser(c).id, c.req.valid("param").clientId);
			return c.json({ ok: true as const });
		}
	)
	.patch(
		"/:clientId",
		describe({
			errors: [nameError, appNotFoundError],
			response: oauthAppSchema,
			summary: "Change your app's name, website or redirect addresses",
			tags: ["oauth-apps"],
		}),
		requireUser,
		writeLimit,
		idempotent(),
		validate("param", clientIdParam),
		validate("json", oauthAppUpdateSchema),
		async (c) =>
			c.json(
				await updateApp(
					currentUser(c).id,
					c.req.valid("param").clientId,
					c.req.valid("json")
				)
			)
	)
	.delete(
		"/:clientId",
		describe({
			description:
				"Nobody can sign in with it any more, and its tokens stop at once.",
			errors: [appNotFoundError],
			response: okSchema,
			summary: "Delete your app for good",
			tags: ["oauth-apps"],
		}),
		requireUser,
		writeLimit,
		idempotent(),
		validate("param", clientIdParam),
		async (c) => {
			await deleteApp(currentUser(c).id, c.req.valid("param").clientId);
			return c.json({ ok: true as const });
		}
	)
	.post(
		"/:clientId/secret",
		describe({
			description:
				"The old secret and every token of the app stop at once. The answer holds the new secret once.",
			errors: [appNotFoundError],
			response: oauthAppSecretSchema,
			summary: "Give your app a new secret",
			tags: ["oauth-apps"],
		}),
		requireUser,
		writeLimit,
		idempotent({ maxStoredBytes: 0 }),
		validate("param", clientIdParam),
		async (c) =>
			c.json(
				await rotateSecret(currentUser(c).id, c.req.valid("param").clientId)
			)
	)
	.get(
		"/:clientId/consent",
		describe({
			description:
				"For the page at titan.tf/connect/authorize: who made the app, and what it would receive about you. 404 when the app is gone, turned off or its owner is banned.",
			errors: [appNotFoundError],
			response: oauthConsentInfoSchema,
			summary: "What an app asks you to share",
			tags: ["oauth-apps"],
		}),
		requireUser,
		readLimit,
		validate("param", clientIdParam),
		async (c) =>
			c.json(
				await consentInfo(c.req.valid("param").clientId, currentUser(c).id)
			)
	);
