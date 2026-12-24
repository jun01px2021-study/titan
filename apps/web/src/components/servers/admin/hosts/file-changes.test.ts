import { describe, expect, test } from "bun:test";

import { fileChangeText, joinPath, takenNames } from "./file-changes";

describe("changes to a server's files", () => {
	test("names that are taken are found in any case, as the folder spells them", () => {
		const entries = [{ name: "MapList.txt" }, { name: "motd.txt" }];
		expect(
			takenNames([{ name: "maplist.TXT" }, { name: "new.txt" }], entries)
		).toEqual(["MapList.txt"]);
		expect(takenNames([{ name: "new.txt" }], entries)).toEqual([]);
	});

	test("a change the machine still works on is not called done", () => {
		const change = { kind: "delete", path: "maps/old" } as const;
		expect(fileChangeText(change, { ok: true, pending: false })).toBe(
			"Deleted"
		);
		expect(fileChangeText(change, { ok: true, pending: true })).toContain(
			"still working"
		);
	});

	test("a name goes in the folder on screen", () => {
		expect(joinPath("", " a.txt ")).toBe("a.txt");
		expect(joinPath("cfg", "a.txt")).toBe("cfg/a.txt");
	});
});
