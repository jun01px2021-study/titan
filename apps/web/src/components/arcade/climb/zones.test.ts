import { describe, expect, test } from "bun:test";
import { ZONES } from "@hype/contracts/climb-engine";
import type { PlayPlace, PlayStage } from "@hype/tf-stage";

import { type Clearance, MissingClearance } from "./clearance";
import { type Game, newGame } from "./scene";
import { createZones } from "./zones";

const PROBLEM = "The map did not load";
/** Longer than the first pause before a map is asked for again (retry.ts). */
const PAUSE = 2000;

/** Flat, empty ground 200 metres wide: the tower fits at once. */
function emptyGrid(): Clearance {
	const columns = 40 * 40;
	return {
		bits: new Uint8Array(Math.ceil(columns / 8)),
		cell: 5,
		heights: new Uint8Array(columns),
		origin: [-100, 0, -100],
		size: [40, 1, 40],
		tops: new Int16Array(columns).fill(-1),
	};
}

/** Waits for something that comes in idle time. */
async function until(done: () => boolean) {
	const end = Date.now() + 4000;
	while (!done() && Date.now() < end) {
		// biome-ignore lint/performance/noAwaitInLoops: polling
		await new Promise((resolve) => setTimeout(resolve, 5));
	}
	expect(done()).toBe(true);
}

/** Long enough for a map asked for by mistake to have come. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

/** Zones over a stage whose maps load, or not, as `broken` says. */
function setUp(
	fetchGrid: (map: string) => Promise<Clearance> = async () => emptyGrid()
) {
	const broken = new Set<string>();
	const shows: string[] = [];
	const errors: unknown[] = [];
	const clock = { ms: 0 };
	const map = { visible: true };
	const answer = (where: PlayPlace) => (broken.has(where.id) ? PROBLEM : null);
	const stage = {
		liveMap: () => map,
		maps: async () =>
			ZONES.map((zone) => ({ id: zone.map, sun: { direction: [0, -1, 0] } })),
		prepareMap: async (where: PlayPlace) => answer(where),
		showMap: (where: PlayPlace) => {
			shows.push(where.id);
			return Promise.resolve(answer(where));
		},
	} as unknown as PlayStage;
	const zones = createZones(
		stage,
		() => undefined,
		(error) => errors.push(error),
		{ fetchGrid, now: () => clock.ms }
	);
	return { broken, clock, errors, map, shows, zones };
}

const climbing = (): Game => newGame("free", "red", "playing", 7);
const [first, second] = ZONES.map((zone) => zone.map) as [string, string];

describe("a map that does not load (#514)", () => {
	test("is asked for again after a pause, not every frame", async () => {
		const { broken, clock, errors, shows, zones } = setUp();
		const game = climbing();
		broken.add(first);
		zones.sync(game);
		await until(() => errors.length === 1);
		zones.sync(game);
		zones.sync(game);
		await settle();
		expect(shows).toEqual([first]);
		expect(zones.live(game)).toBeNull();

		broken.clear();
		clock.ms += PAUSE;
		zones.sync(game);
		await until(() => zones.live(game) !== null);
		expect(shows).toEqual([first, first]);
		expect(errors).toHaveLength(1);
		zones.dispose();
	});

	test("at a checkpoint is hidden, and comes once it loads", async () => {
		const { broken, clock, errors, map, zones } = setUp();
		const game = climbing();
		zones.sync(game);
		await until(() => zones.live(game)?.index === 0);

		broken.add(second);
		game.run.floor = (ZONES[1]?.from ?? 0) + 1;
		zones.sync(game);
		await until(() => errors.length === 1);
		zones.sync(game);
		expect(map.visible).toBe(false);
		expect(game.run.alive).toBe(true);

		broken.clear();
		clock.ms += PAUSE;
		zones.sync(game);
		await until(() => zones.live(game)?.index === 1);
		zones.sync(game);
		expect(map.visible).toBe(true);
		zones.dispose();
	});

	test("has no grid on this site: asked for once, never again", async () => {
		let asked = 0;
		const { clock, errors, shows, zones } = setUp((map) => {
			asked += map === first ? 1 : 0;
			return Promise.reject(new MissingClearance(map));
		});
		const game = climbing();
		zones.sync(game);
		await until(() => errors.length === 1);
		clock.ms += PAUSE * 1000;
		zones.sync(game);
		await settle();
		expect(asked).toBe(1);
		expect(errors).toHaveLength(1);
		expect(shows).toEqual([]);
		zones.dispose();
	});
});
