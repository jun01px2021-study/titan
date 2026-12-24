import { describe, expect, test } from "bun:test";

import {
	checkSource,
	HEAD_BYTES,
	kindOfBytes,
	outputName,
	PICTURE_MAX_BYTES,
	VIDEO_MAX_BYTES,
} from "./files";

/** A file's first bytes, `text` written at `at`. */
function head(text: string, at = 0): Uint8Array {
	const bytes = new Uint8Array(HEAD_BYTES);
	bytes.set(
		[...text].map((c) => c.charCodeAt(0)),
		at
	);
	return bytes;
}

const PNG = head("\u0089PNG");
const GIF = head("GIF89a");
const MP4 = head("ftypisom", 4);
const WEBM = head("\u001aE\u00df\u00a3");

describe("kindOfBytes", () => {
	test("knows pictures, moving pictures and videos", () => {
		expect(kindOfBytes(PNG)).toBe("still");
		expect(kindOfBytes(head("\u00ff\u00d8\u00ff"))).toBe("still");
		expect(kindOfBytes(GIF)).toBe("moving");
		expect(kindOfBytes(MP4)).toBe("video");
		expect(kindOfBytes(head("ftypqt  ", 4))).toBe("video");
		expect(kindOfBytes(head("moov", 4))).toBe("video");
		expect(kindOfBytes(WEBM)).toBe("video");
	});

	test("an animated WebP moves, a plain one does not", () => {
		const webp = head("RIFF");
		webp.set(head("WEBPVP8X").subarray(0, 8), 8);
		expect(kindOfBytes(webp)).toBe("still");
		webp[20] = 0x02;
		expect(kindOfBytes(webp)).toBe("moving");
	});

	test("an iPhone photo is a picture, though its container is a video's", () => {
		expect(kindOfBytes(head("ftypheic", 4))).toBe("still");
		expect(kindOfBytes(head("ftypavif", 4))).toBe("still");
	});

	test("anything else is refused", () => {
		expect(kindOfBytes(head("<svg xmlns"))).toBeNull();
		expect(kindOfBytes(head("PK\u0003\u0004"))).toBeNull();
		expect(kindOfBytes(new Uint8Array())).toBeNull();
	});
});

describe("checkSource", () => {
	test("opens what it can", () => {
		expect(checkSource({ size: 10 }, PNG, false)).toEqual({ kind: "still" });
		expect(checkSource({ size: 10 }, MP4, true)).toEqual({ kind: "video" });
		expect(checkSource({ size: VIDEO_MAX_BYTES }, MP4, true)).toEqual({
			kind: "video",
		});
	});

	test("says why it cannot", () => {
		const why = (size: number, bytes: Uint8Array, video = true) => {
			const answer = checkSource({ size }, bytes, video);
			return "problem" in answer ? answer.problem : "";
		};
		expect(why(0, PNG)).toBe("That file is empty.");
		expect(why(10, head("PK"))).toContain("MP4, WebM or MOV");
		expect(why(10, head("PK"), false)).not.toContain("MP4");
		expect(why(10, MP4, false)).toContain("A video does not work here");
		expect(why(PICTURE_MAX_BYTES + 1, PNG)).toContain("50 MB");
		expect(why(VIDEO_MAX_BYTES + 1, MP4)).toContain("1024 MB");
	});
});

test("names the new file after the old one", () => {
	expect(outputName("My Cool Taunt (1).MP4", "webp")).toBe(
		"my-cool-taunt-1.webp"
	);
	expect(outputName("...", "png")).toBe("studio.png");
	expect(outputName(`${"a".repeat(200)}.mp4`, "gif")).toHaveLength(64);
});
