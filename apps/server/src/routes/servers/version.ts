// Plugin versioning (legacy `updates` + update_patchnumber.php CI hook). The
// published build is the plugins-stable release (services/servers/stable-build,
// titantf/titan#1044): nothing here sets its numbers.
import { Hono } from "hono";
import { z } from "zod";

import { ENV } from "../../env.server";
import { type AppEnv, safeEqual, unauthorized, validate } from "../../lib/http";
import { describe, documentAuth } from "../../lib/route-meta";
import {
	getServersConfig,
	hexColor,
	postWebhook,
} from "../../services/servers/discord";
import { getGameVersion } from "../../services/servers/game";
import {
	setPublishedBuildRequired,
	syncPublishedBuild,
} from "../../services/servers/stable-build";

/** Legacy "New Patch" Discord embed (color #11D76E). */
export function patchMessage(version: string, required: boolean) {
	return {
		embeds: [
			{
				color: hexColor("#11D76E"),
				description: required
					? `A new server patch has been released. It could take up to an hour for the build to be propagated to all servers. All game servers will be forced to update to Patch ${version} as this is a required patch.`
					: `A new server patch has been released. It could take up to an hour for the build to be propagated to all servers. When the servers are empty, they will now attempt to update to Patch ${version} automatically.`,
				title: "New Patch",
			},
		],
	};
}

export async function announcePatch(v: { required: boolean; version: string }) {
	const config = await getServersConfig();
	if (!config.patchWebhookUrl) {
		return false;
	}
	return postWebhook(
		config.patchWebhookUrl,
		patchMessage(v.version, v.required),
		fetch,
		"servers.patch"
	);
}

/**
 * POST /api/servers/version/ci — CI hook (Bearer CI_PATCH_SECRET):
 * { patchno: "major.minor.revision.build", name, commit, required: "0"|"1" }.
 * Publishes the plugins-stable build; `patchno` only names the build that
 * `required` is meant for.
 */
const versionCiResponse = z.object({
	announced: z.boolean().describe("Posted to the patch Discord webhook"),
	build: z.number().int(),
	buildName: z.string(),
	commit: z.string(),
	major: z.number().int(),
	minor: z.number().int(),
	releasedAt: z.string().nullable(),
	required: z.boolean(),
	revision: z.number().int(),
	updatedAt: z.string().nullable(),
});

export const versionRoutes = new Hono<AppEnv>().post(
	"/ci",
	describe({
		description: "CI hook: `Authorization: Bearer $CI_PATCH_SECRET`.",
		errors: [{ code: "UNAUTHORIZED", status: 401 }],
		response: versionCiResponse,
		summary: "Publish a plugin build as the current game version",
	}),
	documentAuth({ role: "ci", schemes: ["bearer"] }),
	(c, next) => {
		const header = c.req.header("authorization") ?? "";
		const token = header.startsWith("Bearer ") ? header.slice(7) : "";
		if (
			!(token && ENV.CI_PATCH_SECRET && safeEqual(token, ENV.CI_PATCH_SECRET))
		) {
			throw unauthorized("Invalid CI token");
		}
		return next();
	},
	validate(
		"json",
		z.object({
			commit: z.string().trim().max(64).default(""),
			name: z.string().trim().max(64).default(""),
			patchno: z
				.string()
				.regex(/^\d+\.\d+\.\d+\.\d+$/, "major.minor.revision.build"),
			required: z.union([z.boolean(), z.enum(["0", "1"])]),
		})
	),
	async (c) => {
		const body = c.req.valid("json");
		// The hook reads plugins-stable now instead of at the next 5-minute
		// run; the body's numbers, name and commit are never stored (#1044).
		// `required` applies only when `patchno` is the build just read.
		await syncPublishedBuild();
		let version = await getGameVersion();
		const required = body.required === true || body.required === "1";
		if (required && !version.required && version.version === body.patchno) {
			version = await setPublishedBuildRequired(true);
		}
		const announced = await announcePatch(version);
		return c.json({ ...version, announced });
	}
);
