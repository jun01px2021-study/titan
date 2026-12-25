import { expect, test } from "bun:test";

import { stillSize } from "./video-preview";

test("stillSize: 4K gets smaller, nothing gets larger or below 720p", () => {
	expect(stillSize(1920, 1080)).toEqual([1920, 1080]);
	expect(stillSize(3840, 2160)).toEqual([2560, 1440]);
	// Very wide: the height still has to be enough for the wall.
	expect(stillSize(7680, 1440)).toEqual([3840, 720]);
});
