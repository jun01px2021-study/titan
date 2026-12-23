// Domain contract: server-admin, the plugins admins upload in the portal
// (titantf/titan#1749). `game/server/plugin_uploads.py` runs on the game host
// every minute, next to the plugin updater, with the server's own token:
//
//   GET  /plugins/uploads             the files this server should have (ETag/304)
//   GET  /plugins/uploads/files/:sha  one of those files
//   POST /plugins/uploads/state       what is installed and since when
//
// Files change on disk at once and load at the next map change. Whether a
// plugin loaded comes from POST /plugins/report (./server-plugins.ts).
import { z } from "zod";

import { optionalText } from "../common";

const Sha256 = z.string().regex(/^[a-f0-9]{64}$/);
const UploadId = z.string().regex(/^[a-f0-9]{24}$/);

export const PLUGIN_UPLOADS_PER_SERVER = 100;
export const PLUGIN_UPLOAD_ERROR_MAX = 200;

export const PluginUploadManifest = z.object({
	uploads: z.array(
		z.object({
			files: z.array(
				z.object({
					/** Relative to `addons/sourcemod/`; the host checks it again. */
					path: z.string(),
					sha256: Sha256,
					size: z.number().int().min(0),
				})
			),
			id: UploadId,
			name: z.string(),
			/** Titan's own count: 1, 2, 3. */
			version: z.number().int().min(1),
		})
	),
});
export type PluginUploadManifest = z.infer<typeof PluginUploadManifest>;

export const PluginUploadFileParams = z.object({ sha: Sha256 });

export const PluginUploadStateBody = z.object({
	/** Map that runs now; "" when unknown. */
	map: optionalText(128),
	/** Seconds since that map started; null when unknown. */
	mapAge: z
		.number()
		.int()
		.min(0)
		.max(365 * 86_400)
		.nullable(),
	uploads: z
		.array(
			z.object({
				/** Why the last try to install failed; "" when it did not. */
				error: optionalText(PLUGIN_UPLOAD_ERROR_MAX),
				id: UploadId,
				/** The files were in place before the current map started. */
				live: z.boolean(),
				/** The installed version; null when none is (left). */
				version: z.number().int().min(1).nullable(),
			})
		)
		.max(PLUGIN_UPLOADS_PER_SERVER),
});
export type PluginUploadStateBody = z.infer<typeof PluginUploadStateBody>;

export const PluginUploadStateResponse = z.object({ ok: z.literal(true) });
export type PluginUploadStateResponse = z.infer<
	typeof PluginUploadStateResponse
>;
