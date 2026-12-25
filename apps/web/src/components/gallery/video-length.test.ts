import { expect, test } from "bun:test";

import { videoLength } from "./video-length";

test("videoLength", () => {
	expect(videoLength(7)).toBe("0:07");
	expect(videoLength(65.4)).toBe("1:05");
	expect(videoLength(3729)).toBe("1:02:09");
});
