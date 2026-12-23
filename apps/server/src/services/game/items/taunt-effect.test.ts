// The Unusual effect of a custom taunt's copy in the backpack list the game
// reads (#1727): titan-cosmetics plays it around the player while the taunt runs.
//   cd apps/server && bun src/scripts/test-run.ts bun test --isolate src/services/game/items/taunt-effect.test.ts
import { expect, test } from "bun:test";

import { UNUSUAL_EFFECTS } from "@hype/contracts/unusual-effect-list";
import { InventoryItemModel, ProfileModel, StoreItemModel } from "@hype/db";
import { InventoryPageSchema } from "@hype/game-contract";

import { setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";

const A = "76561198000004655";

test("an Unusual copy of a taunt is a row that says its effect; another kind of effect is not said", async () => {
	const app = await setupGameTests([]);
	const sim = await createSimServer(app);
	sim.connect(A);
	await sim.flush();
	const taunt = await StoreItemModel.create({
		function: "floss",
		legacyId: 7601,
		name: "Taunt: Floss",
		price: 0,
		quality: "Mythical",
		type: "Taunt",
	});
	const player = await ProfileModel.findOne({ steamId: A }).lean();
	const give = async (unusual?: number) =>
		await InventoryItemModel.create({
			itemId: taunt._id,
			steamId: A,
			unusual,
			userId: player?.userId,
		});
	const list = async () => {
		const res = await sim.request("GET", `/players/${A}/inventory?type=Taunt`);
		return InventoryPageSchema.parse(await res.json()).items;
	};
	const effect = (kind: string) =>
		UNUSUAL_EFFECTS.find((row) => row.kind === kind);

	await give();
	expect((await list())[0]).not.toHaveProperty("tauntSystem");
	const hat = await give(effect("hat")?.id);
	for (const row of await list()) {
		expect(row).not.toHaveProperty("tauntSystem");
	}
	await InventoryItemModel.deleteOne({ _id: hat._id });
	await give(effect("taunt")?.id);
	const items = await list();
	// The plain copies first (#1724): titan-cosmetics keeps the last effect.
	expect(items).toHaveLength(2);
	expect(items[0]).toMatchObject({ count: 1, function: "floss" });
	expect(items[0]).not.toHaveProperty("tauntSystem");
	expect(items[1]).toMatchObject({
		count: 1,
		function: "floss",
		name: `Unusual ${items[0]?.name} (${effect("taunt")?.name})`,
		tauntSystem: effect("taunt")?.system,
	});
}, 120_000);
