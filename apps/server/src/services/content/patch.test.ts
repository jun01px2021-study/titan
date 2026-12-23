// One file into and out of a pack's list (pure part of ./patch).
import { describe, expect, test } from "bun:test";

import { contentUrl } from "./manifest";
import { fileAt, PackPathTakenError, packBaseUrl, patchFiles } from "./patch";

const BASE = "https://cdn.example.com/content/core";
const file = (path: string, digit = "a") => {
	const sha256 = digit.repeat(64);
	return { path, sha256, size: 5, url: contentUrl(BASE, path, sha256) };
};
const gone = (path: string, digit = "a") => ({
	path,
	sha256: digit.repeat(64),
});
const LIST = [file("sound/a b.mp3"), file("sound/c.mp3")];

describe("patchFiles", () => {
	test("adds one file and keeps the rest", () => {
		const added = file("sound/b.mp3", "b");
		const next = patchFiles(LIST, { add: added });
		expect(next).toHaveLength(3);
		expect(next).toEqual(expect.arrayContaining([...LIST, added]));
	});

	test("the same file again is no change, another one is refused", () => {
		expect(patchFiles(LIST, { add: file("sound/c.mp3") })).toBeNull();
		const other = () => patchFiles(LIST, { add: file("Sound/C.mp3", "b") });
		expect(other).toThrow(PackPathTakenError);
	});

	test("removes only the very file that was added", () => {
		expect(patchFiles(LIST, { remove: gone("sound/c.mp3") })).toEqual(
			LIST.slice(0, 1)
		);
		expect(patchFiles(LIST, { remove: gone("sound/c.mp3", "b") })).toBeNull();
		expect(patchFiles(LIST, { remove: gone("sound/x.mp3") })).toBeNull();
	});
});

test("packBaseUrl reads the address the files are under", () => {
	expect(packBaseUrl(LIST)).toBe(BASE);
	expect(packBaseUrl([])).toBeNull();
	expect(
		packBaseUrl([{ ...file("a.mp3"), url: "https://cdn.example.com/other" }])
	).toBeNull();
});

test("fileAt ignores case, as Windows does", () => {
	expect(fileAt(LIST, "SOUND/C.MP3")).toBe(LIST[1]);
	expect(fileAt(LIST, "sound/d.mp3")).toBeUndefined();
});
