// /api/social/gifs: the GIF picker of the post and comment composers (#239).
//
//   GET  /     whether GIFs are on, and KLIPY's key for browsers     signed in
//
// The page asks KLIPY itself with that key; nothing is searched, passed on or
// kept here. Without KLIPY_API_KEY: enabled false, and the site has no button.
import { gifConfigSchema } from "@hype/contracts/gifs-schemas";
import { noQuerySchema } from "@hype/contracts/tf2-shared/query";
import { Hono } from "hono";

import { type AppEnv, requireUser, validate } from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { gifConfig } from "../../services/social/gifs";

export const gifRoutes = new Hono<AppEnv>().get(
	"/",
	describe({
		description:
			"enabled is false and key is null when the server has no key for the GIF provider: the site then shows no GIF button. With a key, the browser asks the provider directly.",
		errors: [{ code: "VALIDATION_ERROR", status: 400 }],
		response: gifConfigSchema,
		summary: "Whether GIFs are on, and the key to search them with",
		tags: ["social"],
	}),
	requireUser,
	validate("query", noQuerySchema),
	(c) => c.json(gifConfig())
);
