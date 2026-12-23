// Plugins admins upload in the portal (titantf/titan#1749): mods see them,
// admins check, save, move, return, remove. An upload puts code on game
// servers, so everything that writes is for admins, checked here again, only
// for servers in the admin's own scope, and in the staff log.
// Rules: ../../../services/servers/plugin-uploads.
import { type Context, Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	objectId,
	rateLimit,
	requireRole,
	validate,
} from "../../../lib/http";
import { idempotent } from "../../../lib/idempotency";
import { describe } from "../../../lib/route-meta";
import { staffActorOf } from "../../../lib/staff-audit";
import { logStaffAction } from "../../../services/admin/logs";
import {
	assertEveryServerScope,
	assertServersWithinScope,
} from "../../../services/admin/server-scope";
import { checkUpload } from "../../../services/servers/plugin-uploads/check";
import { inspectUpload } from "../../../services/servers/plugin-uploads/inspect";
import {
	listUploads,
	readUpload,
} from "../../../services/servers/plugin-uploads/read";
import {
	retryOn,
	returnTo,
	setLive,
} from "../../../services/servers/plugin-uploads/versions";
import {
	type MayTouch,
	PLUGIN_UPLOAD_CHANGED,
	PLUGIN_UPLOAD_REFUSED,
	PLUGIN_UPLOAD_TAKEN,
	saveUpload,
	setTargets,
} from "../../../services/servers/plugin-uploads/write";
import type { LogSave } from "../../../services/servers/templates/shared";
import {
	checkForm,
	checkResponse,
	detailResponse,
	filesOf,
	keepOf,
	listResponse,
	revisionSchema,
	saveForm,
	seenOf,
	targetsOf,
	targetsSchema,
} from "./plugin-uploads-schema";
import { idParam } from "./shared";

/** The staff log row of a change, written in its transaction. */
const logAs =
	(c: Context<AppEnv>): LogSave =>
	(action, session) =>
		logStaffAction(staffActorOf(c), action, { session });

/**
 * Staff limited to some servers change only what stays on those. A template
 * or a game mode can get other servers later, so those need every server.
 */
const mayTouch =
	(c: Context<AppEnv>): MayTouch =>
	async ({ serverIds, shared }) => {
		await assertServersWithinScope(staffActorOf(c), serverIds);
		if (shared) {
			await assertEveryServerScope(staffActorOf(c));
		}
	};

const uploadLimit = rateLimit({
	key: "servers.plugin-uploads",
	max: 30,
	windowMs: 60_000,
});
const revisionBody = z.object({ revision: revisionSchema });

export const pluginUploadRoutes = new Hono<AppEnv>()
	.get(
		"/plugin-uploads",
		describe({
			response: listResponse,
			summary: "Uploaded plugins, and the servers, templates and modes to pick",
		}),
		requireRole("mod"),
		async (c) => c.json(await listUploads())
	)
	.post(
		"/plugin-uploads/check",
		describe({
			request: checkForm,
			response: checkResponse,
			summary:
				"Check the files of a plugin upload: name, version, what it replaces, what is missing (stores nothing)",
		}),
		requireRole("admin"),
		uploadLimit,
		async (c) => {
			const form = await c.req.parseBody({ all: true });
			const inspected = inspectUpload(await filesOf(form));
			const { check } = await checkUpload(inspected, keepOf(form));
			return c.json(check);
		}
	)
	.post(
		"/plugin-uploads",
		describe({
			errors: [
				PLUGIN_UPLOAD_REFUSED,
				PLUGIN_UPLOAD_CHANGED,
				PLUGIN_UPLOAD_TAKEN,
			],
			request: saveForm,
			response: detailResponse,
			status: 201,
			summary:
				"Save an uploaded plugin, or its next version (loads at the next map change)",
		}),
		requireRole("admin"),
		uploadLimit,
		idempotent(),
		async (c) => {
			const form = await c.req.parseBody({ all: true });
			const id = await saveUpload(
				{
					files: await filesOf(form),
					keep: keepOf(form),
					seen: seenOf(form),
					targets: targetsOf(form),
				},
				logAs(c),
				mayTouch(c)
			);
			return c.json(await readUpload(id), 201);
		}
	)
	.get(
		"/plugin-uploads/:id",
		describe({
			response: detailResponse,
			summary: "An uploaded plugin with its versions and every server's result",
		}),
		requireRole("mod"),
		validate("param", idParam),
		async (c) => c.json(await readUpload(c.req.valid("param").id))
	)
	.put(
		"/plugin-uploads/:id/targets",
		describe({
			errors: [PLUGIN_UPLOAD_CHANGED],
			response: detailResponse,
			summary: "Choose the servers, templates and modes of an uploaded plugin",
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", idParam),
		validate("json", revisionBody.extend({ targets: targetsSchema })),
		async (c) => {
			const { id } = c.req.valid("param");
			await setTargets(id, c.req.valid("json"), logAs(c), mayTouch(c));
			return c.json(await readUpload(id));
		}
	)
	.post(
		"/plugin-uploads/:id/return",
		describe({
			errors: [PLUGIN_UPLOAD_CHANGED],
			response: detailResponse,
			summary: "Put an uploaded plugin on another kept version",
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", idParam),
		validate("json", revisionBody.extend({ version: z.number().int().min(1) })),
		async (c) => {
			const { id } = c.req.valid("param");
			await returnTo(id, c.req.valid("json"), logAs(c), mayTouch(c));
			return c.json(await readUpload(id));
		}
	)
	.post(
		"/plugin-uploads/:id/retry",
		describe({
			response: detailResponse,
			summary: "Try a failed version again on one server",
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", idParam),
		validate("json", z.object({ serverId: objectId })),
		async (c) => {
			const { id } = c.req.valid("param");
			const { serverId } = c.req.valid("json");
			await retryOn(id, serverId, logAs(c), mayTouch(c));
			return c.json(await readUpload(id));
		}
	)
	.post(
		"/plugin-uploads/:id/remove",
		describe({
			errors: [PLUGIN_UPLOAD_CHANGED],
			response: detailResponse,
			summary: "Take an uploaded plugin off every server (versions are kept)",
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", idParam),
		validate("json", revisionBody),
		async (c) => {
			const { id } = c.req.valid("param");
			const { revision } = c.req.valid("json");
			await setLive(id, { live: false, revision }, logAs(c), mayTouch(c));
			return c.json(await readUpload(id));
		}
	)
	.post(
		"/plugin-uploads/:id/restore",
		describe({
			errors: [PLUGIN_UPLOAD_CHANGED, PLUGIN_UPLOAD_TAKEN],
			response: detailResponse,
			summary: "Put a removed plugin back with its version and servers",
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", idParam),
		validate("json", revisionBody),
		async (c) => {
			const { id } = c.req.valid("param");
			const { revision } = c.req.valid("json");
			await setLive(id, { live: true, revision }, logAs(c), mayTouch(c));
			return c.json(await readUpload(id));
		}
	);
