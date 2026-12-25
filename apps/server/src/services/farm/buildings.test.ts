// Farm buildings: each bought once for its price, and what they add to the
// idle pay. Hours from before a building stand at the old rate, and the day's
// limit stays where it is.
import { describe, expect, test } from "bun:test";
import {
	FARM_BUILDING_IDS,
	FARM_BUILDINGS,
	farmBuilding,
} from "@hype/contracts/farm-buildings";
import { FARM_IDLE_DAY } from "@hype/contracts/farm-idle";

import { race, setupTestDb } from "../commerce/test-helpers";
import { buyFarmBuilding, collectFarmIdle, getFarm } from "./farm";
import {
	at,
	creditsOf,
	DAY_MS,
	ledger,
	opts,
	player,
	plotOf,
	ripe,
	stock,
	T0,
} from "./test-helpers";
import { visitFarm } from "./world";

setupTestDb("farm-buildings");

const HOUR = 3_600_000;
const ALL = FARM_BUILDINGS.reduce((sum, b) => sum + b.priceCents, 0);

describe("buying", () => {
	test("each building costs its price once, and visitors see it", async () => {
		const p = await player(ALL);
		for (const { id, priceCents } of FARM_BUILDINGS) {
			// biome-ignore lint/performance/noAwaitInLoops: buildings are bought one after the other
			const result = await buyFarmBuilding(p.id, id, opts(T0));
			expect(result.costCents).toBe(priceCents);
			expect(result.state.buildings).toContain(id);
		}
		expect(await creditsOf(p.userId)).toBe(0);
		expect(await ledger(p.userId, "farm.building_buy")).toHaveLength(
			FARM_BUILDINGS.length
		);
		const visit = await visitFarm(p.steamId, null, T0);
		expect(visit.buildings).toEqual([...FARM_BUILDING_IDS]);
	});

	test("one the farm has is not for sale", async () => {
		const p = await player(ALL);
		await buyFarmBuilding(p.id, "silo", opts(T0));
		await expect(buyFarmBuilding(p.id, "silo", opts(T0))).rejects.toMatchObject(
			{ code: "BUILDING_NOT_FOR_SALE", status: 409 }
		);
		expect(await creditsOf(p.userId)).toBe(
			ALL - farmBuilding("silo").priceCents
		);
	});

	test("the same building pressed twice at once is paid once", async () => {
		const p = await player(ALL);
		await stock(p.userId, {});
		const { failed, ok } = await race(2, () =>
			buyFarmBuilding(p.id, "shed", opts(T0))
		);
		expect(ok).toHaveLength(1);
		expect(failed).toHaveLength(1);
		expect(await creditsOf(p.userId)).toBe(
			ALL - farmBuilding("shed").priceCents
		);
	});

	test("none without the credits", async () => {
		const p = await player(farmBuilding("greenhouse").priceCents - 1);
		await expect(
			buyFarmBuilding(p.id, "greenhouse", opts(T0))
		).rejects.toMatchObject({ code: "INSUFFICIENT_FUNDS" });
		expect(await plotOf(p.userId)).toBeNull();
	});
});

describe("idle pay", () => {
	test("rises from the purchase on, not for the hours before", async () => {
		const p = await player(ALL);
		await ripe(p.userId, "corn");
		const { state } = await buyFarmBuilding(
			p.id,
			"greenhouse",
			opts(at(2 * HOUR))
		);
		expect(state.idle).toMatchObject({
			perHour: { cents: 19.5, xp: 4 },
			waiting: { cents: 26, xp: 8 },
		});
		// Two hours at 13 cents, then two at 19.5.
		const later = await getFarm(p.id, opts(at(4 * HOUR)));
		expect(later.idle.waiting).toEqual({ cents: 65, xp: 16 });
	});

	test("all four double it and leave the day's limit alone", async () => {
		const p = await player(ALL);
		await ripe(p.userId, "corn");
		for (const id of FARM_BUILDING_IDS) {
			// biome-ignore lint/performance/noAwaitInLoops: buildings are bought one after the other
			await buyFarmBuilding(p.id, id, opts(T0));
		}
		const hour = await getFarm(p.id, opts(at(HOUR)));
		expect(hour.idle).toMatchObject({
			perDay: FARM_IDLE_DAY,
			waiting: { cents: 26, xp: 8 },
		});
		const paid = await collectFarmIdle(p.id, opts(at(3 * DAY_MS)));
		expect(paid).toMatchObject({
			creditsCents: FARM_IDLE_DAY.cents,
			xp: FARM_IDLE_DAY.xp,
		});
	});
});
