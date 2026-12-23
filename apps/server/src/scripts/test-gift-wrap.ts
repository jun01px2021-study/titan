#!/usr/bin/env bun
/**
 * Dev/test only: one Gift Wrap and one tradable item for a demo user, for the
 * e2e flow of Gift Wrap (#1351).
 *
 *   HYPE_TEST_SESSIONS=true bun src/scripts/test-gift-wrap.ts --user u06
 *
 * Prints JSON { inventoryId, name }. Refuses wherever test sessions are
 * refused (NODE_ENV production, https auth origin, no opt-in).
 */
import { parseArgs } from "node:util";

const { values: args } = parseArgs({
	options: { user: { default: "u06", type: "string" } },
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
const { ensureGiftWrapItem, GIFT_WRAP_ID } = await import(
	"../services/inventory/gift-wrap-item"
);
const { grantItems } = await import("../services/inventory/items");
const { DEMO_PEOPLE, demoSteamId } = await import("./seed-demo/data");

/** Its own name, so the flow finds this copy and no seeded one. */
const NAME = "Snowball Trail";
let exit = 0;
try {
	await createDb(ENV, { appName: "hype-test-gift-wrap" });
	const index = DEMO_PEOPLE.findIndex((p) => p.key === args.user);
	const steamId = index >= 0 ? demoSteamId(index) : args.user;
	const user = await UserModel.findOne({ steamId }).lean();
	if (!user) {
		throw new Error(`No demo user ${args.user}: seed first`);
	}
	await ensureGiftWrapItem();
	const wrap = await StoreItemModel.findOne({ legacyId: GIFT_WRAP_ID }).lean();
	if (!wrap) {
		throw new Error("The Gift Wrap is not in the catalog");
	}
	const item =
		(await StoreItemModel.findOne({ name: NAME }).lean()) ??
		(await StoreItemModel.create({
			description: "Leaves a trail of snowballs behind you.",
			image: "images/items/trails/okami.png",
			isTradable: true,
			name: NAME,
			price: 1800,
			quality: "Legendary",
			type: "Trail",
		}));
	const owner = { steamId, userId: String(user._id) };
	const cause = { cause: { origin: "unknown" } } as const;
	await grantItems(owner, String(wrap._id), 1, undefined, cause);
	const [inventoryId] = await grantItems(
		owner,
		String(item._id),
		1,
		undefined,
		cause
	);
	console.log(JSON.stringify({ inventoryId: String(inventoryId), name: NAME }));
} catch (error) {
	console.error((error as Error).message);
	exit = 1;
} finally {
	await mongoose.disconnect();
}
process.exit(exit);
