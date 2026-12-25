// Plugins the owners of sponsored servers uploaded (titantf/titan#672): mods
// can look and read the source; admins download the files, approve or refuse.
// Approved, a plugin is one of the uploads of ./plugin-uploads, for that one
// server. The sponsor's side: ../sponsored-plugins.
import {
	SPONSORED_PLUGIN_FILE_KINDS,
	SPONSORED_PLUGIN_REASON_MAX,
	SPONSORED_PLUGIN_REASON_MIN,
	SPONSORED_PLUGIN_STATES,
} from "@hype/contracts/sponsored-plugin-uploads";
import { SPONSORED_ROLES } from "@hype/contracts/sponsored-server-panel";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	rateLimit,
	requireRole,
	validate,
} from "../../../lib/http";
import { idempotent } from "../../../lib/idempotency";
import { describe } from "../../../lib/route-meta";
import { staffActorOf } from "../../../lib/staff-audit";
import { staffPlaceShape } from "../../../services/servers/format";
import {
	PLUGIN_UPLOAD_CHANGED,
	PLUGIN_UPLOAD_REFUSED,
	PLUGIN_UPLOAD_TAKEN,
} from "../../../services/servers/plugin-uploads/write";
import { SPONSOR_ENDED } from "../../../services/servers/sponsored/map-shared";
import {
	approveSponsoredPlugin,
	refuseSponsoredPlugin,
	sponsoredPluginFile,
	sponsoredPluginReviews,
	sponsoredPluginSource,
} from "../../../services/servers/sponsored/plugin-review";
import { SPONSORED_PLUGIN_DECIDED } from "../../../services/servers/sponsored/plugin-shared";
import { idParam, text } from "./shared";

const FILE_NAME_RE = /[^\w.-]+/g;

const reviewResponse = z.object({
	author: z.string(),
	createdAt: z.string(),
	decidedAt: z.string().nullable(),
	decidedBy: z.string(),
	files: z.array(
		z.object({
			kind: z.enum(SPONSORED_PLUGIN_FILE_KINDS),
			name: z.string(),
			path: z.string().nullable(),
			size: z.number(),
		})
	),
	id: z.string(),
	name: z.string(),
	plugins: z.array(
		z.object({
			author: z.string(),
			description: z.string(),
			file: z.string(),
			name: z.string(),
			version: z.string(),
		})
	),
	reason: z.string(),
	server: z.object({ ...staffPlaceShape, id: z.string() }).nullable(),
	state: z.enum(SPONSORED_PLUGIN_STATES),
	uploadedBy: z.object({
		name: z.string(),
		role: z.enum(SPONSORED_ROLES),
		steamId: z.string(),
	}),
	uploadId: z.string().nullable(),
	version: z.string(),
	warnings: z.array(z.string()),
});
/** The place of the file in the list of the plugin. */
const fileParam = idParam.extend({ index: z.coerce.number().int().min(0) });

export const sponsoredPluginReviewRoutes = new Hono<AppEnv>()
	.get(
		"/sponsored-plugins",
		describe({
			response: z.object({ items: z.array(reviewResponse) }),
			summary:
				"Plugins sponsors uploaded: those that wait, then the last decided",
		}),
		requireRole("mod"),
		async (c) => c.json(await sponsoredPluginReviews())
	)
	.get(
		"/sponsored-plugins/:id/source/:index",
		describe({
			response: z.object({ name: z.string(), text: z.string() }),
			summary: "Read a source file of a sponsor's plugin",
		}),
		requireRole("mod"),
		rateLimit({
			key: "servers.sponsored-plugin-source",
			max: 120,
			windowMs: 60_000,
		}),
		validate("param", fileParam),
		async (c) => {
			const { id, index } = c.req.valid("param");
			return c.json(await sponsoredPluginSource(id, index, staffActorOf(c)));
		}
	)
	.get(
		"/sponsored-plugins/:id/files/:index",
		describe({
			contentType: "application/octet-stream",
			description: "Sent as a file download (Content-Disposition: attachment).",
			summary: "Download a file of a sponsor's plugin, as it was sent",
		}),
		requireRole("admin"),
		rateLimit({
			key: "servers.sponsored-plugin-download",
			max: 30,
			windowMs: 60_000,
		}),
		validate("param", fileParam),
		async (c) => {
			const { id, index } = c.req.valid("param");
			const { bytes, name } = await sponsoredPluginFile(
				id,
				index,
				staffActorOf(c)
			);
			const safe = name
				.slice(name.lastIndexOf("/") + 1)
				.replace(FILE_NAME_RE, "_");
			return new Response(bytes, {
				headers: {
					"Cache-Control": "no-store",
					"Content-Disposition": `attachment; filename="${safe}"`,
					"Content-Length": String(bytes.byteLength),
					"Content-Type": "application/octet-stream",
					"X-Content-Type-Options": "nosniff",
				},
				status: 200,
			});
		}
	)
	.post(
		"/sponsored-plugins/:id/approve",
		describe({
			description:
				"The plugin becomes an uploaded plugin for the sponsored server alone. Only the bytes that were checked go out.",
			errors: [
				SPONSORED_PLUGIN_DECIDED,
				SPONSOR_ENDED,
				PLUGIN_UPLOAD_REFUSED,
				PLUGIN_UPLOAD_CHANGED,
				PLUGIN_UPLOAD_TAKEN,
			],
			response: reviewResponse,
			summary: "Approve a sponsor's plugin for their server",
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", idParam),
		async (c) =>
			c.json(
				await approveSponsoredPlugin(c.req.valid("param").id, staffActorOf(c))
			)
	)
	.post(
		"/sponsored-plugins/:id/refuse",
		describe({
			errors: [SPONSORED_PLUGIN_DECIDED],
			response: reviewResponse,
			summary: "Refuse a sponsor's plugin; they read the reason",
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", idParam),
		validate(
			"json",
			z.object({
				reason: text(SPONSORED_PLUGIN_REASON_MAX).pipe(
					z.string().min(SPONSORED_PLUGIN_REASON_MIN, "Write why")
				),
			})
		),
		async (c) =>
			c.json(
				await refuseSponsoredPlugin(
					c.req.valid("param").id,
					c.req.valid("json").reason,
					staffActorOf(c)
				)
			)
	);
