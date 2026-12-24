import { describe, expect, test } from "bun:test";
import { poseGroupOf } from "@hype/contracts/poses";
import { WARDROBE } from "@hype/contracts/wardrobe-catalog";

import { poseOfImage } from "./pose-tile";

const VERSION = /\?.*$/;

describe("the pose of a shop picture", () => {
	test("each of the site's own poses, by its stored picture", () => {
		for (const { id, image, kind } of WARDROBE) {
			const pose = poseGroupOf(kind) ? id : undefined;
			expect(poseOfImage(image)).toBe(pose);
			expect(poseOfImage(image.replace(VERSION, ""))).toBe(pose);
		}
	});

	test("none for any other item", () => {
		for (const image of ["", "images/items/hat.png", "/site-look/hat-party"]) {
			expect(poseOfImage(image)).toBeUndefined();
		}
	});
});
