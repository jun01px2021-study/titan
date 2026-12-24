// Game domain router: the plugins of each game server (server-admin domain,
// titantf/titan#690; contract packages/game-contract/src/domains/server-plugins.ts).
// Mounted by ../index.ts at /api/game/v1 behind the Bearer server-token
// middleware; each server reads and writes only its own record.
//
//   POST /plugins/report   at every map start: what SourceMod loaded
//   POST /plugins/files    once per map: names, sizes and times of the other
//                          files (titantf/titan#1076, domains/server-files.ts)
//   GET  /plugins/wanted   the plugins staff switched off (ETag/304), with the
//                          server's template (services/servers/templates)
//   GET  /plugins/uploads, /plugins/uploads/files/:sha, POST /plugins/uploads/state
//                          plugins admins upload (titantf/titan#1749, contract
//                          domains/plugin-uploads.ts), for the host's updater
import {
	PluginReportBody,
	PluginReportResponse,
	PluginUploadFileParams,
	PluginUploadManifest,
	PluginUploadStateBody,
	PluginUploadStateResponse,
	PluginWantedResponse,
	ServerFilesBody,
	ServerFilesResponse,
} from "@hype/game-contract";
import { Hono } from "hono";

import { notFound, validate } from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import {
	manifestFile,
	manifestFor,
} from "../../../services/servers/plugin-uploads/manifest";
import { recordUploadState } from "../../../services/servers/plugin-uploads/state";
import {
	recordPluginReport,
	wantedPlugins,
} from "../../../services/servers/plugins";
import { recordServerFiles } from "../../../services/servers/server-files";
import { type GameEnv, gameServer, perServerLimit } from "../auth";
import { jsonWithEtag } from "../etag";

export const serverPluginsGameRoutes = new Hono<GameEnv>()
	.post(
		"/plugins/report",
		describe({
			response: PluginReportResponse,
			summary: "Report the plugins SourceMod loaded on the calling server",
			tags: ["game"],
		}),
		perServerLimit("game.plugins.report", 30),
		validate("json", PluginReportBody),
		async (c) => {
			const { plugins, template } = c.req.valid("json");
			await recordPluginReport(gameServer(c)._id, plugins, template);
			return c.json(PluginReportResponse.parse({ ok: true }));
		}
	)
	.post(
		"/plugins/files",
		describe({
			response: ServerFilesResponse,
			summary:
				"Report the gamedata, phrases, configs and other files of the calling server",
			tags: ["game"],
		}),
		perServerLimit("game.plugins.files", 30),
		validate("json", ServerFilesBody),
		async (c) => {
			await recordServerFiles(gameServer(c)._id, c.req.valid("json"));
			return c.json(ServerFilesResponse.parse({ ok: true }));
		}
	)
	.get(
		"/plugins/wanted",
		describe({
			response: PluginWantedResponse,
			summary: "Plugins staff switched off on the calling server (ETag/304)",
			tags: ["game"],
		}),
		perServerLimit("game.plugins.wanted", 120),
		async (c) =>
			jsonWithEtag(
				c,
				PluginWantedResponse.parse(await wantedPlugins(gameServer(c)._id))
			)
	)
	.get(
		"/plugins/uploads",
		describe({
			response: PluginUploadManifest,
			summary:
				"Files of the plugins admins uploaded for the calling server (ETag/304)",
			tags: ["game"],
		}),
		perServerLimit("game.plugins.uploads", 30),
		async (c) =>
			jsonWithEtag(
				c,
				PluginUploadManifest.parse(await manifestFor(gameServer(c)._id))
			)
	)
	.get(
		"/plugins/uploads/files/:sha",
		describe({
			contentType: "application/octet-stream",
			summary: "One uploaded file of the calling server, by its sha256",
			tags: ["game"],
		}),
		perServerLimit("game.plugins.uploads.files", 300),
		validate("param", PluginUploadFileParams),
		async (c) => {
			const { sha } = c.req.valid("param");
			const bytes = await manifestFile(gameServer(c)._id, sha);
			if (!bytes) {
				throw notFound("This server has no such file");
			}
			return new Response(bytes, {
				headers: {
					"Cache-Control": "private, no-store",
					"Content-Type": "application/octet-stream",
				},
			});
		}
	)
	.post(
		"/plugins/uploads/state",
		describe({
			response: PluginUploadStateResponse,
			summary: "Report which uploaded plugins the calling server installed",
			tags: ["game"],
		}),
		perServerLimit("game.plugins.uploads.state", 30),
		validate("json", PluginUploadStateBody),
		async (c) => {
			await recordUploadState(gameServer(c)._id, c.req.valid("json"));
			return c.json(PluginUploadStateResponse.parse({ ok: true }));
		}
	);
