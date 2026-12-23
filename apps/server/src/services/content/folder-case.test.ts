import { describe, expect, test } from "bun:test";

import { oneFolderSpelling } from "./folder-case";
import { contentUrl } from "./manifest";

const file = (path: string) => ({
	path,
	url: contentUrl("https://cdn.example.com/content/mode-sf2", path),
});
const paths = (...list: string[]) =>
	oneFolderSpelling(list.map(file)).map(({ path }) => path);

describe("oneFolderSpelling", () => {
	test("gives a folder the spelling most of its files use", () => {
		expect(
			paths(
				"materials/models/CoF/Slower/face.vtf",
				"materials/models/CoF/Slower/hand.vtf",
				"materials/models/cof/slower/hand_normal.vtf",
				"materials/models/cof/craig/Body.vtf"
			)
		).toEqual([
			"materials/models/CoF/Slower/face.vtf",
			"materials/models/CoF/Slower/hand.vtf",
			"materials/models/CoF/Slower/hand_normal.vtf",
			"materials/models/CoF/craig/Body.vtf",
		]);
	});
	test("counts a folder by its place, not by its name alone", () => {
		expect(paths("a/Boss/1", "a/Boss/2", "b/boss/3")).toEqual([
			"a/Boss/1",
			"a/Boss/2",
			"b/boss/3",
		]);
	});
	test("an even count gives the same answer in any order", () => {
		expect(paths("CoF/a", "cof/b")).toEqual(["CoF/a", "CoF/b"]);
		expect(paths("cof/b", "CoF/a")).toEqual(["CoF/b", "CoF/a"]);
	});
	test("keeps file names and the address each file is stored at", () => {
		const [, , moved] = oneFolderSpelling(
			["CoF/A.vtf", "CoF/B.vtf", "cof/c.VTF"].map(file)
		);
		expect(moved?.path).toBe("CoF/c.VTF");
		expect(moved?.url).toBe(file("cof/c.VTF").url);
	});
	test("leaves a pack with one spelling as it is", () => {
		const files = ["maps/a.bsp", "sound/A/b.wav"].map(file);
		const same = oneFolderSpelling(files);
		expect(same).toEqual(files);
		expect(same[0]).toBe(files[0]);
	});
});
