// Play time with a worn pet (#1608): a minute is one XP and a little hunger,
// once, whatever is sent again; nothing while AFK, without a pet or on a
// developer's server; and the game reads the loadout again only when the level
// or the hunger is another one.
//
// Run: bun test src/services/game/economy/pet-playtime.test.ts
import { describe, expect, test } from "bun:test";
import { PET_SLOT_ID } from "@hype/contracts/pets";
import { GamePlaytimeDayModel, LoadoutSlotModel } from "@hype/db";

import type { SimServer } from "../testing/sim";
import { A, setupEconomyTests, simServer } from "./economy.fixtures";
import { accrualOf, storedPet, wearPet } from "./pet.fixtures";

setupEconomyTests();

/** How long before now the player joined. */
const JOINED = 560;

/** A server with A on it for long enough to report 540 seconds. */
async function start(options?: Parameters<typeof simServer>[0]) {
	const sim = await simServer(options);
	const now = sim.now();
	sim.connect(A, "Player", now - JOINED);
	await sim.flush();
	return { now, sim };
}

/** Queue one playtime report over [from, to]. */
function report(
	sim: SimServer,
	seconds: { afk?: number; red?: number; spectator?: number },
	window: { from: number; to: number }
) {
	for (const [key, delta] of Object.entries(seconds)) {
		sim.counter(A, `playtime:${key}`, delta);
	}
	sim.flushCounters(A, window);
}

const loadoutRev = async (sim: SimServer) =>
	(await sim.revs([A])).revs[A]?.loadout;

describe("a minute with a pet", () => {
	test("is one XP and a little hunger", async () => {
		const { now, sim } = await start();
		const pet = await wearPet(A, { food: 80, xp: 100 });
		report(sim, { red: 540 }, { from: now - 540, to: now });
		await sim.flush();
		// 9 minutes; a full pet lasts 480.
		const after = await storedPet(pet.id);
		expect(after.xp).toBe(109);
		expect(after.food).toBeCloseTo(80 - 900 / 480, 6);
		expect((await accrualOf(A)).petActiveAt).toBeGreaterThan(0);
	});

	test("seconds that fill no minute wait for the next report", async () => {
		const { now, sim } = await start();
		const pet = await wearPet(A, { xp: 0 });
		report(sim, { red: 90 }, { from: now - 540, to: now - 450 });
		await sim.flush();
		expect((await storedPet(pet.id)).xp).toBe(1);
		report(sim, { red: 90 }, { from: now - 450, to: now - 360 });
		await sim.flush();
		expect((await storedPet(pet.id)).xp).toBe(3);
	});

	test("counts once: sent again, or in a second report of the same time", async () => {
		const { now, sim } = await start();
		const pet = await wearPet(A, { xp: 0 });
		const window = { from: now - 240, to: now };
		report(sim, { red: 240 }, window);
		await sim.flush({ duplicate: true });
		expect((await storedPet(pet.id)).xp).toBe(4);

		report(sim, { red: 240 }, window);
		await sim.flush();
		// The report was taken for the 30 seconds a session may be over its time
		// (../players-chat/playtime.ts); the pet's clock had passed all of it.
		const day = await GamePlaytimeDayModel.findOne({ steamId: A }).lean();
		expect(day?.total).toBe(270);
		expect((await storedPet(pet.id)).xp).toBe(4);
	});

	test("while AFK or watching counts nothing, and stops the perks", async () => {
		const { now, sim } = await start();
		const pet = await wearPet(A, { food: 80, xp: 0 });
		report(sim, { red: 60 }, { from: now - 540, to: now - 480 });
		await sim.flush();
		expect((await accrualOf(A)).petActiveAt).toBeGreaterThan(0);

		report(sim, { afk: 120, red: 120 }, { from: now - 480, to: now - 360 });
		await sim.flush();
		const afk = await storedPet(pet.id);
		expect(afk.xp).toBe(1);
		expect((await accrualOf(A)).petActiveAt).toBeUndefined();

		report(sim, { red: 60 }, { from: now - 360, to: now - 300 });
		await sim.flush();
		expect((await accrualOf(A)).petActiveAt).toBeGreaterThan(0);
		report(sim, { spectator: 120 }, { from: now - 300, to: now - 180 });
		await sim.flush();
		expect((await storedPet(pet.id)).xp).toBe(2);
		expect((await accrualOf(A)).petActiveAt).toBeUndefined();
	});

	test("a report with some AFK seconds counts the others, without perks", async () => {
		const { now, sim } = await start();
		const pet = await wearPet(A, { xp: 0 });
		report(sim, { afk: 300, red: 540 }, { from: now - 540, to: now });
		await sim.flush();
		expect((await storedPet(pet.id)).xp).toBe(4);
		expect((await accrualOf(A)).petActiveAt).toBeUndefined();
	});

	test("counts for the worn pet only, and for none once it is taken off", async () => {
		const { now, sim } = await start();
		const first = await wearPet(A, { xp: 0 });
		const second = await wearPet(A, { xp: 0 });
		report(sim, { red: 60 }, { from: now - 540, to: now - 480 });
		await sim.flush();
		expect((await storedPet(first.id)).xp).toBe(0);
		expect((await storedPet(second.id)).xp).toBe(1);
		// The note the perks read names this pet.
		const { petActiveId } = await accrualOf(A);
		expect(String(petActiveId)).toBe(second.id);

		await LoadoutSlotModel.deleteMany({ slot: PET_SLOT_ID });
		report(sim, { red: 60 }, { from: now - 480, to: now - 420 });
		await sim.flush();
		expect((await storedPet(second.id)).xp).toBe(1);
		expect((await accrualOf(A)).petActiveAt).toBeUndefined();
	});

	test("counts nothing on a developer's server", async () => {
		const { now, sim } = await start({ devSteamIds: [A], trust: "dev" });
		const pet = await wearPet(A, { food: 80, xp: 0 });
		report(sim, { red: 540 }, { from: now - 540, to: now });
		await sim.flush();
		expect(await storedPet(pet.id)).toEqual({ food: 80, xp: 0 });
	});
});

describe("the loadout is read again", () => {
	/** Whether one minute with this pet changes the loadout revision. */
	async function changes(fields: { food: number; xp: number }) {
		const { now, sim } = await start();
		const pet = await wearPet(A, fields);
		const before = await loadoutRev(sim);
		report(sim, { red: 60 }, { from: now - 60, to: now });
		await sim.flush();
		expect((await storedPet(pet.id)).xp).toBe(fields.xp + 1);
		return (await loadoutRev(sim)) !== before;
	}

	test("when it reaches a level", async () => {
		expect(await changes({ food: 80, xp: 59 })).toBe(true);
	});

	test("when it gets hungry", async () => {
		expect(await changes({ food: 50.1, xp: 0 })).toBe(true);
	});

	test("and not for a minute that changes neither", async () => {
		expect(await changes({ food: 80, xp: 0 })).toBe(false);
	});
});
