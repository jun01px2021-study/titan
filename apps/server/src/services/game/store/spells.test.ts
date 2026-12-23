// Halloween spells (#1681): one use puts the spell on until the player's
// session ends; one per kind, a replacement only when the player agreed, and
// a refund takes the spell off again.
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import { GamePresenceModel, PlayerSpellModel } from "@hype/db";
import type { SpellsSection } from "@hype/game-contract";

import type { App } from "../../../app";
import { setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { spellSessionRuns } from "./spells";
import {
	A,
	give,
	join,
	only,
	owned,
	resetStore,
	STORE_MODELS,
	seedItems,
} from "./test-kit";

const HORSESHOES = 5101;
const GANGREEN = 5102;
const DIE_JOB = 5103;
const EXORCISM = 5104;
const MINUTE = 60_000;

let app: App;

setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests([...STORE_MODELS]);
}, 120_000);

beforeEach(resetStore);

const seedSpells = () =>
	seedItems(
		[
			{ function: "Item_SpellHeadlessHorseshoes", legacyId: HORSESHOES },
			{ function: "Item_SpellGangreenFootprints", legacyId: GANGREEN },
			{ function: "Item_SpellDieJob", legacyId: DIE_JOB },
			{ function: "Item_SpellExorcism", legacyId: EXORCISM },
		].map((i) => ({ ...i, quality: "Rare", type: "Consumable" }))
	);

/** One server, player A on it with `n` of every spell. */
async function start(n = 2) {
	const ids = await seedSpells();
	const sim = await createSimServer(app);
	await join(sim, A);
	for (const id of ids.values()) {
		// biome-ignore lint/performance/noAwaitInLoops: seeding in order
		await give(A, id, n);
	}
	return { ids, sim };
}

async function use(sim: SimServer, legacyId: number, replace?: boolean) {
	const row = sim.emit(
		"store.consume",
		A,
		{
			itemRef: String(legacyId),
			slot: 1,
			...(replace === undefined ? {} : { replace }),
		},
		{ immediate: true }
	);
	const { results } = await sim.flush();
	return { id: sim.eventId(row.seq), result: only(results, sim, row.seq) };
}

async function refund(sim: SimServer, consumeEventId: string) {
	const row = sim.emit("store.consume.undelivered", A, {
		consumeEventId,
		reason: "test",
	});
	const { results } = await sim.flush();
	return only(results, sim, row.seq);
}

/** The functions of the section `spells` as `sim` gets it. */
async function spellsOn(sim: SimServer): Promise<string[]> {
	const snap = await sim.snapshot(A, { sections: ["spells"] });
	const sections = snap.body?.sections as { spells: SpellsSection };
	return sections.spells.items.map((i) => i.function);
}

/** Move everything A did so far `ms` into the past. */
async function age(ms: number) {
	const back = (d: Date) => new Date(d.getTime() - ms);
	for (const p of await GamePresenceModel.find({ steamId: A }).lean()) {
		// biome-ignore lint/performance/noAwaitInLoops: a handful of rows
		await GamePresenceModel.updateOne(
			{ _id: p._id },
			{
				$set: {
					endedAt: p.endedAt ? back(p.endedAt) : null,
					startedAt: back(p.startedAt),
				},
			}
		);
	}
	for (const s of await PlayerSpellModel.find({ steamId: A }).lean()) {
		// biome-ignore lint/performance/noAwaitInLoops: a handful of rows
		await PlayerSpellModel.updateOne(
			{ _id: s._id },
			{ $set: { usedAt: back(s.usedAt) } }
		);
	}
}

describe("spellSessionRuns", () => {
	const at = (min: number) => new Date(Date.UTC(2026, 0, 1, 12, min));
	const span = (from: number, to: number | null) => ({
		endedAt: to === null ? null : at(to),
		startedAt: at(from),
	});

	test("runs while connected, however long ago the use was", () => {
		expect(spellSessionRuns(at(0), [span(-5, null)], at(500))).toBe(true);
	});

	test("survives gaps of up to ten minutes, in any order of rows", () => {
		const spans = [span(39, null), span(-5, 20), span(30, 31)];
		expect(spellSessionRuns(at(0), spans, at(120))).toBe(true);
		expect(spellSessionRuns(at(0), [span(-5, 20)], at(30))).toBe(true);
	});

	test("ends after a longer gap and does not come back", () => {
		expect(spellSessionRuns(at(0), [span(-5, 20)], at(31))).toBe(false);
		expect(
			spellSessionRuns(at(0), [span(-5, 20), span(31, null)], at(32))
		).toBe(false);
	});

	test("overlapping connections count once", () => {
		const spans = [span(-5, 40), span(10, 20), span(45, null)];
		expect(spellSessionRuns(at(0), spans, at(60))).toBe(true);
	});
});

describe("Halloween spells (#1681)", () => {
	test("one use spends one unit and the spell is on", async () => {
		const { ids, sim } = await start();
		expect(await spellsOn(sim)).toEqual([]);
		const { result } = await use(sim, HORSESHOES);
		expect(result.status).toBe("applied");
		expect(result.result).toMatchObject({ remaining: 1, serverSide: false });
		expect(await owned(A, ids.get(HORSESHOES))).toBe(1);
		expect(await spellsOn(sim)).toEqual(["Item_SpellHeadlessHorseshoes"]);
	});

	test("the same spell again is refused and not spent", async () => {
		const { ids, sim } = await start();
		await use(sim, HORSESHOES);
		const again = await use(sim, HORSESHOES, true);
		expect(again.result).toMatchObject({
			code: "SPELL_ACTIVE",
			status: "rejected",
		});
		expect(await owned(A, ids.get(HORSESHOES))).toBe(1);
	});

	test("another of the kind only replaces it when the player agreed", async () => {
		const { ids, sim } = await start();
		await use(sim, HORSESHOES);
		const asked = await use(sim, GANGREEN);
		expect(asked.result).toMatchObject({
			code: "SPELL_REPLACE",
			status: "rejected",
		});
		expect(await owned(A, ids.get(GANGREEN))).toBe(2);
		expect(await spellsOn(sim)).toEqual(["Item_SpellHeadlessHorseshoes"]);
		const agreed = await use(sim, GANGREEN, true);
		expect(agreed.result.status).toBe("applied");
		expect(await spellsOn(sim)).toEqual(["Item_SpellGangreenFootprints"]);
	});

	test("spells of different kinds are on together", async () => {
		const { sim } = await start();
		await use(sim, HORSESHOES);
		await use(sim, EXORCISM);
		await use(sim, DIE_JOB);
		expect(await spellsOn(sim)).toEqual([
			"Item_SpellDieJob",
			"Item_SpellExorcism",
			"Item_SpellHeadlessHorseshoes",
		]);
	});

	test("without a unit nothing is on", async () => {
		await seedSpells();
		const sim = await createSimServer(app);
		await join(sim, A);
		const { result } = await use(sim, HORSESHOES);
		expect(result).toMatchObject({ code: "NOT_OWNED", status: "rejected" });
		expect(await spellsOn(sim)).toEqual([]);
		expect(await PlayerSpellModel.countDocuments()).toBe(0);
	});

	test("a refund gives the unit back and takes the spell off", async () => {
		const { ids, sim } = await start();
		const { id } = await use(sim, HORSESHOES);
		expect((await refund(sim, id)).status).toBe("applied");
		expect(await owned(A, ids.get(HORSESHOES))).toBe(2);
		expect(await spellsOn(sim)).toEqual([]);
	});

	test("a refunded replacement brings the first spell back", async () => {
		const { sim } = await start();
		await use(sim, HORSESHOES);
		const { id } = await use(sim, GANGREEN, true);
		await refund(sim, id);
		expect(await spellsOn(sim)).toEqual(["Item_SpellHeadlessHorseshoes"]);
	});

	test("a refunded spell that was replaced since then stays off", async () => {
		const { sim } = await start();
		const first = await use(sim, HORSESHOES);
		const second = await use(sim, GANGREEN, true);
		await refund(sim, first.id);
		expect(await spellsOn(sim)).toEqual(["Item_SpellGangreenFootprints"]);
		await refund(sim, second.id);
		expect(await spellsOn(sim)).toEqual([]);
	});

	test("stays on through a map change and on another of our servers", async () => {
		const { sim } = await start();
		await use(sim, HORSESHOES);
		sim.mapChange("koth_harvest_final");
		await age(60 * MINUTE);
		expect(await spellsOn(sim)).toEqual(["Item_SpellHeadlessHorseshoes"]);
		sim.disconnect(A);
		await sim.flush();
		await age(5 * MINUTE);
		const other = await createSimServer(app);
		await join(other, A);
		expect(await spellsOn(other)).toEqual(["Item_SpellHeadlessHorseshoes"]);
	});

	test("ends when the player was gone for more than ten minutes", async () => {
		const { ids, sim } = await start();
		await use(sim, HORSESHOES);
		sim.disconnect(A);
		await sim.flush();
		await age(11 * MINUTE);
		await join(sim, A);
		expect(await spellsOn(sim)).toEqual([]);
		// Nothing of the kind is on any more: the next use needs no answer.
		const next = await use(sim, GANGREEN);
		expect(next.result.status).toBe("applied");
		expect(await owned(A, ids.get(GANGREEN))).toBe(1);
		expect(await spellsOn(sim)).toEqual(["Item_SpellGangreenFootprints"]);
	});
});
