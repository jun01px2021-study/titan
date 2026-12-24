import { describe, expect, test } from "bun:test";
import type {
	OwnOutfit,
	PlayMerc,
	PlayMercSpec,
	PlayStage,
} from "@hype/tf-stage";
import { Group, Object3D, Scene } from "three";

import { createClimber, type Look, type OwnLook } from "./climber";
import type { HeadEffectOptions } from "./head-effect";
import { HULL } from "./layout";
import { newGame } from "./scene";

const SCOUT: Look = { cls: "scout", team: "red" };
const SOLDIER: Look = { cls: "soldier", team: "red" };
const UNUSUAL: OwnOutfit = { cosmetics: [], effect: 13 };

/** Lets everything that is on its way arrive. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

interface Made {
	gone: boolean;
	merc: PlayMerc;
	spec: PlayMercSpec;
}

/** A stage that hands out empty mercs, twice as large as the hull; `wait`
 * holds one back. */
function fakeStage(wait: (spec: PlayMercSpec) => Promise<void> | null) {
	const scene = new Scene();
	const mercs: Made[] = [];
	const stage = {
		async merc(spec: PlayMercSpec) {
			await wait(spec);
			const made: Made = {
				gone: false,
				merc: {
					dispose() {
						made.gone = true;
					},
					group: new Group(),
					head: new Object3D(),
					measure: async () => ({
						height: HULL.height * 2,
						radius: HULL.radius,
					}),
					play: () => undefined,
					pose: async () => undefined,
					shade: () => undefined,
				},
				spec,
			};
			mercs.push(made);
			return made.merc;
		},
		scene,
	} as unknown as PlayStage;
	return { mercs, scene, stage };
}

interface Played {
	gone: boolean;
	options: HeadEffectOptions;
	time: number;
}

function fakeOwn(outfit: OwnLook["outfit"]) {
	const played: Played[] = [];
	const own: OwnLook = {
		effect(options) {
			const playing: Played = { gone: false, options, time: 0 };
			played.push(playing);
			return Promise.resolve({
				dispose() {
					playing.gone = true;
				},
				update(dt: number) {
					playing.time += dt;
				},
			});
		},
		outfit,
	};
	return { own, played };
}

const shown = (mercs: Made[]) => mercs.filter((made) => !made.gone);

describe("the climber's own look (#514)", () => {
	test("his unusual effect plays over his head at the size he is drawn", async () => {
		const { mercs, scene, stage } = fakeStage(() => null);
		const { own, played } = fakeOwn(async () => UNUSUAL);
		const climber = await createClimber(stage, SCOUT, own);
		await settle();

		const [worn] = shown(mercs);
		expect(shown(mercs)).toHaveLength(1);
		expect(worn?.spec.cosmetics).toBe(UNUSUAL.cosmetics);
		expect(played).toHaveLength(1);
		const options = played[0]?.options;
		expect(options?.head === worn?.merc.head).toBe(true);
		expect(options?.scene === scene).toBe(true);
		expect(options?.id).toBe(13);
		expect(options?.scale).toBe(0.5);

		climber.sync(newGame("free", "red", "ready", 1), 0.25, null);
		expect(played[0]?.time).toBe(0.25);

		climber.dispose();
		expect(played[0]?.gone).toBe(true);
		expect(shown(mercs)).toHaveLength(0);
	});

	test("another class takes the effect away with the hat", async () => {
		const { mercs, stage } = fakeStage(() => null);
		const { own, played } = fakeOwn(async (look) =>
			look.cls === "scout" ? UNUSUAL : null
		);
		const climber = await createClimber(stage, SCOUT, own);
		await settle();
		await climber.setLook(SOLDIER);
		await settle();

		expect(played.map((one) => one.gone)).toEqual([true]);
		expect(shown(mercs).map((made) => made.spec.cls)).toEqual(["soldier"]);
	});

	test("hats without an effect play none", async () => {
		const { mercs, stage } = fakeStage(() => null);
		const { own, played } = fakeOwn(async () => ({ cosmetics: [] }));
		await createClimber(stage, SCOUT, own);
		await settle();

		expect(shown(mercs)[0]?.spec.cosmetics).toEqual([]);
		expect(played).toHaveLength(0);
	});

	test("back to the first class before the second stood keeps the first", async () => {
		const soldier = Promise.withResolvers<void>();
		const { mercs, stage } = fakeStage((spec) =>
			spec.cls === "soldier" ? soldier.promise : null
		);
		const { own, played } = fakeOwn(async () => UNUSUAL);
		const climber = await createClimber(stage, SCOUT, own);
		await settle();
		const away = climber.setLook(SOLDIER);
		await climber.setLook({ ...SCOUT });
		soldier.resolve();
		await away;
		await settle();

		expect(shown(mercs).map((made) => made.spec.cls)).toEqual(["scout"]);
		expect(played.map((one) => one.gone)).toEqual([false]);
	});

	test("he is dressed after all when that cut his dressing short", async () => {
		const soldier = Promise.withResolvers<void>();
		const slow = Promise.withResolvers<OwnOutfit>();
		let asked = 0;
		const { mercs, stage } = fakeStage((spec) =>
			spec.cls === "soldier" ? soldier.promise : null
		);
		const { own, played } = fakeOwn(() => {
			asked += 1;
			return asked === 1 ? slow.promise : Promise.resolve(UNUSUAL);
		});
		const climber = await createClimber(stage, SCOUT, own);
		const away = climber.setLook(SOLDIER);
		await climber.setLook({ ...SCOUT });
		slow.resolve(UNUSUAL);
		soldier.resolve();
		await away;
		await settle();

		expect(shown(mercs)).toHaveLength(1);
		expect(shown(mercs)[0]?.spec.cls).toBe("scout");
		expect(shown(mercs)[0]?.spec.cosmetics).toBe(UNUSUAL.cosmetics);
		expect(played.map((one) => one.gone)).toEqual([false]);
	});
});
