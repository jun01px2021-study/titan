import { describe, expect, test } from "bun:test";

import { edgeProfile, paintStrip, sampleProfile } from "./flat-strip";
import {
	cameraAt,
	groundAt,
	poseAt,
	RING,
	runClip,
	runSpeed,
} from "./run-path";
import {
	alphaAt,
	createTrailState,
	hammerToMetres,
	ITEM_TRAIL,
	lifeLeft,
	lookRgb,
	lookSprite,
	spriteUrl,
	stepTrail,
	TRAIL,
	trailHex,
	trailLabel,
	trailRgb,
	trailSpec,
	widthAt,
} from "./trail";

describe("trail.sp numbers", () => {
	test("Hammer units to metres", () => {
		expect(hammerToMetres(1)).toBeCloseTo(0.0254, 6);
		expect(hammerToMetres(15)).toBeCloseTo(0.381, 6);
	});

	test("width runs from 15 new to 6 at its end", () => {
		expect(widthAt(1)).toBe(15);
		expect(widthAt(0)).toBe(6);
		expect(widthAt(0.5)).toBe(10.5);
	});

	test("alpha is renderamt times the life left", () => {
		expect(alphaAt(1)).toBe(1);
		expect(alphaAt(0.25)).toBe(0.25);
		expect(alphaAt(0)).toBe(0);
	});

	test("life left over the 3 second lifetime", () => {
		expect(lifeLeft(3, 0)).toBe(1);
		expect(lifeLeft(3, 1.5)).toBe(0.5);
		expect(lifeLeft(3, 4)).toBe(0);
		expect(lifeLeft(10, 0)).toBe(1);
	});

	test("colour reads as Plus_HexToRgb, white when empty or bad", () => {
		expect(trailRgb("#FF8000")).toEqual([255, 128, 0]);
		expect(trailRgb("00ff00")).toEqual([0, 255, 0]);
		expect(trailRgb("ff")).toEqual([0, 0, 255]);
		expect(trailRgb("")).toEqual([255, 255, 255]);
		expect(trailRgb("#zzzzzz")).toEqual([255, 255, 255]);
		expect(trailHex("#ff8000")).toBe("#FF8000");
	});

	test("sprites by type", () => {
		expect(spriteUrl(1)).toBe("/hud/tf2/sprites/spotlight.webp");
		expect(spriteUrl(2)).toBe("/hud/tf2/sprites/laser.webp");
		expect(spriteUrl(3)).toBe("/hud/tf2/sprites/laserbeam.webp");
	});

	test("labels", () => {
		expect(trailLabel("soldier", { color: "#ff0000", type: 1 })).toBe(
			"Soldier running with a Solid trail in #FF0000"
		);
		expect(trailLabel("heavy", { color: "#ff0000", type: 0 })).toBe(
			"Heavy running with no trail"
		);
	});
});

describe("trail ageing", () => {
	test("adds a point only past 2 units, at most every 3/256 s", () => {
		const state = createTrailState();
		stepTrail(state, [0, 0, 0], 0);
		expect(state.points).toHaveLength(1);
		// Too soon.
		stepTrail(state, [1, 0, 0], 0.001);
		expect(state.points).toHaveLength(1);
		// Late enough, but under 2 units away.
		stepTrail(state, [hammerToMetres(1.5), 0, 0], 0.05);
		expect(state.points).toHaveLength(1);
		stepTrail(state, [hammerToMetres(3), 0, 0], 0.1);
		expect(state.points).toHaveLength(2);
		expect(state.points[1]?.dieTime).toBeCloseTo(3.1, 6);
	});

	test("drops points once their lifetime is over", () => {
		const state = createTrailState();
		stepTrail(state, [0, 0, 0], 0);
		stepTrail(state, [1, 0, 0], 1);
		stepTrail(state, [2, 0, 0], 3.5);
		expect(state.points.map((point) => point.x)).toEqual([1, 2]);
	});

	test("keeps at most 256 points", () => {
		const state = createTrailState();
		for (let i = 0; i < 400; i += 1) {
			stepTrail(state, [i, 0, 0], i * 0.001 * TRAIL.lifetime);
		}
		expect(state.points.length).toBeLessThanOrEqual(TRAIL.maxPoints);
	});
});

describe("item trails (titan-effects/trail.sp)", () => {
	const look = { color: "ff0000", sprite: "/t.png", type: 0 as const };

	test("draw the item's sprite in white, for 1 second, added on top", () => {
		expect(lookSprite(look)).toBe("/t.png");
		expect(lookRgb(look)).toEqual([255, 255, 255]);
		// A paint tints it (#309); a gradient moves on with the time.
		expect(lookRgb({ ...look, tint: "66FF00" })).toEqual([102, 255, 0]);
		const moving = { ...look, tint: "pulse 2 FF0000 0000FF" };
		expect(lookRgb(moving, 0)).toEqual([255, 0, 0]);
		expect(lookRgb(moving, 1)).toEqual([0, 0, 255]);
		expect(trailSpec(look)).toBe(ITEM_TRAIL);
		expect(ITEM_TRAIL).toEqual({
			additive: true,
			lifetime: 1,
			textureRes: 0.05,
		});
		expect(lookSprite({ color: "", type: 0 })).toBeNull();
		expect(lookSprite({ color: "", type: 2 })).toBe(spriteUrl(2));
	});

	test("repeat the sprite every 20 units along the trail", () => {
		const state = createTrailState();
		stepTrail(state, [0, 0, 0], 0, ITEM_TRAIL);
		stepTrail(state, [hammerToMetres(20), 0, 0], 0.1, ITEM_TRAIL);
		expect(state.points[0]?.v).toBe(0);
		expect(state.points[1]?.v).toBeCloseTo(1, 6);
		expect(state.points[1]?.dieTime).toBeCloseTo(1.1, 6);
	});

	test("keep v at 0 for the Titan+ trail", () => {
		const state = createTrailState();
		stepTrail(state, [0, 0, 0], 0);
		stepTrail(state, [1, 0, 0], 0.1);
		expect(state.points.every((point) => point.v === 0)).toBe(true);
	});
});

describe("run path", () => {
	test("he runs round the ring facing the way he goes", () => {
		const pose = poseAt(0);
		expect(pose.x).toBeCloseTo(RING.centre[0] + RING.radius, 6);
		expect(pose.z).toBeCloseTo(RING.centre[1], 6);
		// Front is +z at rotation 0; the way ahead at angle 0 is +z.
		expect(Math.sin(pose.heading)).toBeCloseTo(0, 6);
		expect(Math.cos(pose.heading)).toBeCloseTo(1, 6);
		const lap = poseAt(Math.PI * 2 * RING.radius);
		expect(lap.x).toBeCloseTo(pose.x, 6);
	});

	test("class speeds and clips", () => {
		expect(runSpeed("soldier")).toBeCloseTo(hammerToMetres(240), 6);
		expect(runSpeed("scout")).toBeCloseTo(hammerToMetres(400), 6);
		expect(runClip("spy")).toBe("run_secondary");
		expect(runClip("soldier")).toBe("run_primary");
	});

	test("ground wraps round the ring", () => {
		expect(groundAt([0, 1, 2, 3], 0)).toBe(0);
		expect(groundAt([0, 1, 2, 3], Math.PI / 4)).toBeCloseTo(0.5, 6);
		expect(groundAt([0, 1, 2, 3], Math.PI * 1.75)).toBeCloseTo(1.5, 6);
		expect(groundAt([], 1)).toBe(0);
	});

	test("the camera looks at the ring from outside it", () => {
		const view = cameraAt(poseAt(0), 0);
		const [cx, cz] = RING.centre;
		const away = Math.hypot(view.position[0] - cx, view.position[2] - cz);
		expect(away).toBeGreaterThan(RING.radius);
	});
});

describe("flat strip", () => {
	const sprite = {
		// 2 by 2: a dark left column and a bright right one.
		data: new Uint8ClampedArray([
			0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 255, 255, 255, 255, 255,
		]),
		height: 2,
		width: 2,
	};

	test("profile is the mean of the top and bottom rows", () => {
		const profile = edgeProfile(sprite);
		expect(Array.from(profile)).toEqual([0, 0, 0, 1, 1, 1]);
		expect(sampleProfile(profile, 0.25)[0]).toBeCloseTo(0, 6);
		expect(sampleProfile(profile, 0.5)[0]).toBeCloseTo(0.5, 6);
		expect(sampleProfile(profile, 0.75)[0]).toBeCloseTo(1, 6);
	});

	test("head is wider and more opaque than the tail", () => {
		const target = {
			data: new Uint8ClampedArray(200 * 100 * 4),
			height: 100,
			width: 200,
		};
		const flat = new Float32Array([1, 1, 1, 1, 1, 1]);
		paintStrip(target, flat, [255, 0, 0]);
		const column = (x: number) => {
			let count = 0;
			let alpha = 0;
			for (let y = 0; y < 100; y += 1) {
				const a = target.data[(y * 200 + x) * 4 + 3] ?? 0;
				if (a > 0) {
					count += 1;
					alpha = a;
				}
			}
			return { alpha, count };
		};
		const tail = column(40);
		const head = column(178);
		expect(head.count).toBeGreaterThan(tail.count);
		expect(head.alpha).toBeGreaterThan(tail.alpha);
		expect(head.count / Math.max(1, tail.count)).toBeLessThanOrEqual(
			15 / 6 + 0.5
		);
		expect(target.data[1]).toBe(0);
	});
});
