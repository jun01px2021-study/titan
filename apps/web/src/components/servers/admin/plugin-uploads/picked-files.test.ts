// The picked files of a plugin upload: paths of a folder, a file picked twice,
// and the path sent once staff choose a folder.
import { describe, expect, test } from "bun:test";

import { placeUpload } from "@hype/contracts/plugin-upload-paths";

import {
	addPicked,
	FOLDER_CHOICES,
	folderOf,
	movedTo,
	pickedBytes,
	pickedFrom,
	pickedKey,
} from "./picked-files";

const file = (name: string, text = "x") =>
	new File([text], name, { lastModified: 1 });

describe("picking", () => {
	test("a file without a folder goes by its name", () => {
		expect(pickedFrom([file("rocket.smx")]).map((p) => p.path)).toEqual([
			"rocket.smx",
		]);
	});

	test("the same path picked again takes the old one's place", () => {
		const old = pickedFrom([file("a.smx", "1"), file("b.txt")]);
		const next = addPicked(old, pickedFrom([file("a.smx", "123")]));
		expect(next.map((p) => p.path)).toEqual(["a.smx", "b.txt"]);
		expect(pickedBytes(next)).toBe(4);
	});

	test("the key changes with the content and with the place", () => {
		const one = [{ file: file("a.txt", "1"), path: "a.txt" }];
		const longer = [{ file: file("a.txt", "12"), path: "a.txt" }];
		const moved = [{ file: file("a.txt", "1"), path: "data/a.txt" }];
		expect(
			new Set([pickedKey(one), pickedKey(longer), pickedKey(moved)]).size
		).toBe(3);
	});
});

describe("folders", () => {
	test("plugins is not a choice: a .smx always goes there", () => {
		expect(FOLDER_CHOICES as readonly string[]).not.toContain("plugins");
	});

	test("reads the folder of a placed file", () => {
		expect(folderOf("gamedata/a.txt")).toBe("gamedata");
		expect(folderOf("cfg/a.txt")).toBeNull();
		expect(folderOf(null)).toBeNull();
	});

	test("a chosen folder is where the server puts the file", () => {
		const sent = movedTo("data", "rocket/list.txt", "configs/list.txt");
		expect(sent).toBe("data/list.txt");
		expect(placeUpload(sent).path).toBe("data/list.txt");
		expect(movedTo("data", "x/list.cfg", null)).toBe("data/list.cfg");
		expect(movedTo("data", "x", "configs/rocket/list.cfg")).toBe(
			"data/rocket/list.cfg"
		);
	});
});
