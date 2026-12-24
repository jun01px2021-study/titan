import { describe, expect, test } from "bun:test";

import { actClip, joinClips } from "../src/act-clip";
import type { ClipLibrary } from "../src/clips";

const THREE = await import("three");

/** A clip of one second that moves the hips from one height to another. */
function rise(name: string, from: number, to: number) {
	return new THREE.AnimationClip(name, 1, [
		new THREE.VectorKeyframeTrack(
			"hips.position",
			[0, 1],
			[0, from, 0, 0, to, 0]
		),
	]);
}

/** A library with these clips for every class. */
function libraryOf(...clips: InstanceType<typeof THREE.AnimationClip>[]) {
	const library: ClipLibrary = {
		clip(_cls, name) {
			const clip = clips.find((entry) => entry.name === name);
			return Promise.resolve(
				clip
					? {
							clip,
							info: {
								category: "taunt",
								length: 1,
								loop: true,
								name,
								title: name,
							},
						}
					: null
			);
		},
		list: () => Promise.resolve([]),
	};
	return library;
}

describe("joinClips", () => {
	const joined = joinClips(THREE, [rise("a", 0, 1), rise("b", 5, 6)]);
	const [track] = joined.tracks;

	test("plays them one after the other and ends where it began", () => {
		expect(joined.name).toBe("a+b");
		expect(Array.from(track?.values ?? [])).toEqual([
			0, 0, 0, 0, 1, 0, 0, 5, 0, 0, 6, 0, 0, 0, 0,
		]);
		expect(track?.times.at(-1)).toBeCloseTo(joined.duration);
	});

	test("keeps the keys in order, with time to move between", () => {
		const times = Array.from(track?.times ?? []);
		expect(times).toEqual([...times].sort((a, b) => a - b));
		expect((times[2] ?? 0) - (times[1] ?? 0)).toBeGreaterThan(0.2);
	});

	test("a bone with one key holds still to the end of its clip", () => {
		const still = new THREE.AnimationClip("still", 2, [
			new THREE.VectorKeyframeTrack("hips.position", [0], [0, 3, 0]),
		]);
		const [hips] = joinClips(THREE, [still, rise("b", 5, 6)]).tracks;
		expect(hips?.times[1]).toBeCloseTo(2);
		expect(hips?.values[4]).toBe(3);
	});
});

describe("actClip", () => {
	test("one clip plays as it is", async () => {
		const kick = rise("kazotsky_kick", 0, 1);
		const act = await actClip(THREE, libraryOf(kick), "spy", {
			clip: "kazotsky_kick",
		});
		expect(act).toEqual({ armed: false, clip: kick });
	});

	test("some in a row become one, without those the class lacks", async () => {
		const library = libraryOf(rise("killer_joke", 0, 1), rise("replay", 2, 3));
		const both = await actClip(THREE, library, "spy", {
			clip: ["killer_joke", "replay"],
		});
		expect(both?.clip.name).toBe("killer_joke+replay");
		const one = await actClip(THREE, library, "spy", {
			clip: ["killer_joke", "no_such_clip"],
		});
		expect(one?.clip.name).toBe("killer_joke");
	});

	test("a class with none of them has no act", async () => {
		expect(
			await actClip(THREE, libraryOf(), "spy", { clip: "conga" })
		).toBeNull();
	});
});
