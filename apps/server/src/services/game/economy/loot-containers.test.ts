// Trash bags (#339) and cardboard boxes (#179): the loot table of each, and
// `economy.loot` with them, paid once, up to the hourly cap.
import { describe, expect, test } from "bun:test";
import { StoreItemModel } from "@hype/db";
import type { LootResult } from "@hype/game-contract";

import {
	A,
	joined,
	loot,
	profileOf,
	resultOf,
	setupEconomyTests,
	simServer,
} from "./economy.fixtures";
import {
	CONTAINERS,
	type ContainerFind,
	type ContainerKind,
	rollContainer,
} from "./loot-containers";

setupEconomyTests();

const KINDS = Object.keys(CONTAINERS) as ContainerKind[];

/** A card and a hat of each rarity: every find has something to give. */
const seedCatalog = () =>
	StoreItemModel.insertMany([
		{ name: "Series 1: Scout", quality: "Common", type: "Trading Card" },
		...["Common", "Uncommon", "Rare", "Epic", "Legendary"].map((quality) => ({
			name: `${quality} Hat`,
			price: 500,
			quality,
			type: "Cosmetic",
		})),
	]);

const foundSomething = (result: LootResult) => {
	const { gems, items, luckycoins, xp } = result.granted;
	return gems + luckycoins + xp + items.length > 0;
};

describe("the loot tables", () => {
	test("each number of a table is one find, as often as it says", () => {
		for (const kind of KINDS) {
			const { odds } = CONTAINERS[kind];
			const total = Object.values(odds).reduce((sum, n) => sum + n, 0);
			expect(total).toBe(100);
			const seen: Record<ContainerFind, number> = {
				card: 0,
				gems: 0,
				item: 0,
				xp: 0,
			};
			for (let n = 0; n < total; n += 1) {
				const find = rollContainer(kind, (min, max) => {
					expect([min, max]).toEqual([0, total]);
					return n;
				});
				seen[find] += 1;
			}
			expect(seen).toEqual({ ...odds });
		}
	});

	test("a player finds under one card and one item an hour in each", () => {
		for (const kind of KINDS) {
			const { hourlyCap, odds } = CONTAINERS[kind];
			expect((hourlyCap * odds.card) / 100).toBeLessThan(1);
			expect((hourlyCap * odds.item) / 100).toBeLessThan(1);
		}
	});
});

describe("economy.loot", () => {
	test("a search pays once, also when it is sent more than once", async () => {
		await seedCatalog();
		const sim = await simServer();
		await joined(sim, A);
		const row = loot(sim, A, { kind: "trashBag", source: "trashBag" });
		const { responses } = await sim.flush({ concurrent: 4 });
		const results = resultOf(sim, responses, row.seq);
		const applied = results.filter((r) => r?.status === "applied");
		expect(applied).toHaveLength(1);
		await sim.drain();
		const result = applied[0]?.result as LootResult;
		expect(result.kind).toBe("trashBag");
		const p = await profileOf(A);
		expect(p?.gems ?? 0).toBe(result.granted.gems);
		expect(p?.luckycoins ?? 0).toBe(result.granted.luckycoins);
	});

	test("up to the hourly cap of each container, always with a find", async () => {
		await seedCatalog();
		const sim = await simServer();
		await joined(sim, A);
		for (const kind of KINDS) {
			const cap = CONTAINERS[kind].hourlyCap;
			const rows = Array.from({ length: cap + 1 }, () =>
				loot(sim, A, { kind, source: kind })
			);
			// biome-ignore lint/performance/noAwaitInLoops: one container after the other
			const { results } = await sim.flush();
			const all = rows.map((r) => results.get(sim.eventId(r.seq)));
			for (const r of all.slice(0, cap)) {
				expect(r?.status).toBe("applied");
				expect(foundSomething(r?.result as LootResult)).toBe(true);
			}
			expect(all[cap]).toMatchObject({ code: "LOOT_CAP", status: "rejected" });
		}
	});

	test("no other source (INVALID_SOURCE)", async () => {
		const sim = await simServer();
		await joined(sim, A);
		const rows = [
			loot(sim, A, { kind: "trashBag", source: "cardboardBox" }),
			loot(sim, A, { kind: "cardboardBox", source: "supplyDrop" }),
			loot(sim, A, { kind: "gems", source: "trashBag" }),
		];
		const { results } = await sim.flush();
		for (const row of rows) {
			expect(results.get(sim.eventId(row.seq))).toMatchObject({
				code: "INVALID_SOURCE",
				status: "rejected",
			});
		}
	});
});
