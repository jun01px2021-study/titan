import { describe, expect, test } from "bun:test";

import {
	GALLERY_VIDEO_ERROR_CODES as CODES,
	GALLERY_VIDEO_LIMITS as LIMITS,
} from "@hype/contracts/gallery-videos";
import { ApiError } from "@hype/contracts/http-client";

import { finishDelay, isVideoFile, videoParts, videoProblem } from "./videos";

const file = (over: Partial<Pick<File, "name" | "size" | "type">> = {}) => ({
	name: "clip.mp4",
	size: 1000,
	type: "video/mp4",
	...over,
});

describe("videoProblem", () => {
	test("takes an mp4, also from a browser that names no type", () => {
		expect(videoProblem(file())).toBeNull();
		expect(videoProblem(file({ name: "CLIP.MP4", type: "" }))).toBeNull();
		expect(videoProblem(file({ size: LIMITS.uploadBytes }))).toBeNull();
	});

	test("says what is wrong with another file", () => {
		expect(videoProblem(file({ type: "video/webm" }))).toBe(
			"Use an mp4 video."
		);
		expect(videoProblem(file({ size: 0 }))).toBe("This file is empty.");
		expect(videoProblem(file({ size: LIMITS.uploadBytes + 1 }))).toBe(
			"This video is too large. The limit is 1 GB."
		);
	});
});

test("isVideoFile: any video, so it gets the answer for videos", () => {
	expect(isVideoFile(file({ name: "a.mov", type: "video/quicktime" }))).toBe(
		true
	);
	expect(isVideoFile(file({ type: "" }))).toBe(true);
	expect(isVideoFile(file({ name: "a.png", type: "image/png" }))).toBe(false);
});

describe("videoParts", () => {
	test("counts from 1, and only the last one is smaller", () => {
		const parts = videoParts(LIMITS.partBytes + 10);
		expect(parts).toHaveLength(2);
		expect(parts[0]).toMatchObject({
			part: 1,
			size: LIMITS.partBytes,
			start: 0,
		});
		expect(parts[1]).toMatchObject({
			end: LIMITS.partBytes + 10,
			key: "2",
			part: 2,
			size: 10,
		});
	});

	test("1 GB is 205 parts", () => {
		expect(videoParts(LIMITS.uploadBytes)).toHaveLength(205);
	});
});

describe("finishDelay", () => {
	test("waits for a finish that still runs, but not forever", () => {
		const busy = new ApiError(409, CODES.busy, "busy");
		expect(finishDelay(busy, 1)).toBeGreaterThan(0);
		expect(finishDelay(busy, 12)).toBeNull();
	});

	test("a refusal is the end, a lost connection is not", () => {
		const refused = new ApiError(415, CODES.notAVideo, "no");
		expect(finishDelay(refused, 1)).toBeNull();
		expect(finishDelay(new TypeError("Failed to fetch"), 1)).toBeGreaterThan(0);
	});
});
