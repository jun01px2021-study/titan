// The Files tab of one server: which chips it has, what a chip and a search
// keep, the order, and the words for a file that is not as uploaded.
import { describe, expect, test } from "bun:test";

import type { ServerFile } from "@hype/contracts/staff-server-files";

import { applyListTools } from "@/components/admin/kit/list-tools-rows";

import {
	FILE_SORTS,
	fileFilters,
	fileParts,
	filePill,
	fileText,
} from "./files-model";

const file = (
	path: string,
	kind: ServerFile["kind"],
	patch: Partial<ServerFile> = {}
): ServerFile => ({
	changedAt: "2026-12-01T00:00:00.000Z",
	kind,
	languages: [],
	origin: "titan",
	path,
	size: 100,
	state: "here",
	upload: null,
	...patch,
});

const UPLOAD = {
	origin: "upload",
	upload: { id: "u1", name: "Rocket" },
} as const;

const FILES = [
	file("cfg/server.cfg", "cfg", { size: 900 }),
	file("translations/rocket.phrases.txt", "translations", UPLOAD),
	file("gamedata/rocket.txt", "gamedata", {
		...UPLOAD,
		changedAt: null,
		state: "missing",
	}),
	file("gamedata/tf2.items.txt", "gamedata", {
		changedAt: "2026-12-20T00:00:00.000Z",
	}),
];

const keep = (show: string, q = "", sort = "folder") =>
	applyListTools(
		FILES,
		{ q, show, sort },
		{ filters: fileFilters(FILES), sorts: FILE_SORTS, textOf: fileText }
	).map((f) => fileParts(f.path).name);

describe("the list", () => {
	test("has a chip only for what the server has", () => {
		expect(fileFilters(FILES).map((f) => f.label)).toEqual([
			"Waiting",
			"Uploaded",
			"Gamedata",
			"Phrases",
			"Server settings",
		]);
		expect(fileFilters(FILES.slice(0, 1)).map((f) => f.value)).toEqual(["cfg"]);
	});

	test("chips and search narrow it", () => {
		expect(keep("waiting")).toEqual(["rocket.txt"]);
		expect(keep("gamedata")).toEqual(["rocket.txt", "tf2.items.txt"]);
		expect(keep("all", "phrases rocket")).toEqual(["rocket.phrases.txt"]);
	});

	test("sorts by folder, last change or size", () => {
		expect(keep("all")).toEqual([
			"rocket.txt",
			"tf2.items.txt",
			"rocket.phrases.txt",
			"server.cfg",
		]);
		expect(keep("all", "", "changed")[0]).toBe("tf2.items.txt");
		expect(keep("all", "", "size")[0]).toBe("server.cfg");
	});
});

describe("one file", () => {
	test("splits its folder from its name", () => {
		expect(fileParts("configs/a/b.cfg")).toEqual({
			folder: "configs/a/",
			name: "b.cfg",
		});
	});

	test("says when the server does not have the uploaded file", () => {
		expect(filePill(file("gamedata/a.txt", "gamedata"))).toBeNull();
		for (const state of ["missing", "different"] as const) {
			expect(
				filePill(file("gamedata/a.txt", "gamedata", { state }))?.tone
			).toBe("wait");
		}
	});
});
