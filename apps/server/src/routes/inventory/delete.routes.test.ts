// Deleting an item over HTTP: an awarded title stays (#2019), a title without a
// title key goes. The in-game path is in services/game/items/keepsakes.test.ts.
//   cd apps/server && bun src/scripts/test-run.ts bun test --isolate src/routes/inventory/delete.routes.test.ts
import { afterAll, beforeAll, expect, test } from "bun:test";
import { InventoryItemModel, mongoose, StoreItemModel } from "@hype/db";

import { clearTestDatabase } from "../../testing/db";
import { sessionUserFactory } from "../../testing/session-users";
import { loadTestApp } from "../../testing/test-app";
import { createTestClient } from "../../testing/test-client";

const { app, authEnv } = await loadTestApp({ GAME_REV_WATCHER: "false" });
const { grantItems } = await import("../../services/inventory/testing");
const call = createTestClient(app, {
	origin: authEnv.origin,
	prefix: "/api/inventory",
});
const makeUser = sessionUserFactory(authEnv, {
	steamIdBase: 76_561_198_201_900_000n,
});

beforeAll(async () => {
	await mongoose.connection.asPromise();
	await clearTestDatabase();
}, 60_000);
afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

/** A signed-in player asks to delete their copy of a new title. */
async function deleteTitle(fields: Record<string, unknown>) {
	const user = await makeUser("user");
	const title = await StoreItemModel.create({
		...fields,
		name: "Title: Architect",
		price: 0,
		quality: "Rare",
		type: "Player Title",
	});
	const owner = {
		steamId: user.steamId,
		userId: new mongoose.Types.ObjectId(user.id),
	};
	const [id] = await grantItems(owner, title._id);
	const res = await call("DELETE", `/items/${id}`, { user });
	return {
		body: await res.json(),
		copies: await InventoryItemModel.countDocuments({ _id: id }),
		status: res.status,
	};
}

test("an awarded title is refused and stays", async () => {
	expect(await deleteTitle({ titleKey: "contributor.5" })).toMatchObject({
		body: {
			error: {
				code: "NOT_DELETABLE",
				message: "Awarded titles can't be deleted.",
			},
		},
		copies: 1,
		status: 400,
	});
});

test("the title of a rank contract is refused and stays", async () => {
	const off = { isGiftable: false, isMarketable: false, isTradable: false };
	expect(await deleteTitle(off)).toMatchObject({
		body: { error: { message: "Rewards you earned can't be deleted." } },
		copies: 1,
		status: 400,
	});
});

test("a title without a title key is deleted", async () => {
	expect(await deleteTitle({})).toMatchObject({ copies: 0, status: 200 });
});
