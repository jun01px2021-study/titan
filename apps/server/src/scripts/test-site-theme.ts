#!/usr/bin/env bun
/**
 * Dev/test only: one copy of every launched site theme for a demo user, for the
 * e2e flow of site themes (#1784).
 *
 *   HYPE_TEST_SESSIONS=true bun src/scripts/test-site-theme.ts --user u04
 *
 * Prints JSON { "mann-co": inventoryId, ... }. Refuses wherever test sessions
 * are refused (NODE_ENV production, https auth origin, no opt-in).
 */
import { parseArgs } from "node:util";
import { siteItemLegacyId } from "@hype/contracts/site-items";
import { SITE_THEMES, siteThemeItemId } from "@hype/contracts/site-themes";

const { values: args } = parseArgs({
	options: { user: { default: "u04", type: "string" } },
});

process.env.JOBS_ENABLED = "false";
const { ENV } = await import("../env.server");
const { assertTestSessionsAllowed } = await import("./lib/test-session");
try {
	assertTestSessionsAllowed(ENV);
} catch (error) {
	console.error((error as Error).message);
	process.exit(1);
}

const { createDb, mongoose, StoreItemModel, UserModel } = await import(
	"@hype/db"
);
const { ensureReleasedItems } = await import(
	"../services/inventory/released-items"
);
const { siteItemDefs } = await import("../services/inventory/site-items");
const { grantItems } = await import("../services/inventory/items");
const { DEMO_PEOPLE, demoSteamId } = await import("./seed-demo/data");

const themes = SITE_THEMES.filter(({ launched }) => launched).map(({ id }) => ({
	id,
	legacyId: siteItemLegacyId({ id: siteThemeItemId(id), source: "flair" }),
}));
let exit = 0;
try {
	await createDb(ENV, { appName: "hype-test-site-theme" });
	const index = DEMO_PEOPLE.findIndex((p) => p.key === args.user);
	const steamId = index >= 0 ? demoSteamId(index) : args.user;
	const user = await UserModel.findOne({ steamId }).lean();
	if (!user) {
		throw new Error(`No demo user ${args.user}: seed first`);
	}
	// Only the themes: the demo catalogue stays as the other flows know it.
	const wanted = new Set(themes.map(({ legacyId }) => legacyId));
	await ensureReleasedItems(
		siteItemDefs().filter(({ legacyId }) => wanted.has(legacyId))
	);
	const copies: Record<string, string> = {};
	for (const { id, legacyId } of themes) {
		// biome-ignore lint/performance/noAwaitInLoops: five grants to one player, one after another
		const item = await StoreItemModel.findOne({ legacyId }).lean();
		if (!item) {
			throw new Error(`The site theme ${id} is not in the catalog`);
		}
		const [copy] = await grantItems(
			{ steamId, userId: String(user._id) },
			String(item._id),
			1,
			undefined,
			{ cause: { origin: "unknown" } }
		);
		copies[id] = String(copy);
	}
	console.log(JSON.stringify(copies));
} catch (error) {
	console.error((error as Error).message);
	exit = 1;
} finally {
	await mongoose.disconnect();
}
process.exit(exit);
