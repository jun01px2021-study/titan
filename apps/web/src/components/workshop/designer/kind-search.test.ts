// The type picker: every designer kind sits in one group of the shared item
// type list, and the search narrows by name and description.
import { describe, expect, test } from "bun:test";

import { DESIGNER_KIND_IDS } from "@hype/contracts/workshop-designer";

import { kindGroups } from "./kind-search";

const ids = (search?: string) =>
	kindGroups(search).flatMap((group) => group.kinds.map((kind) => kind.id));

describe("the type picker", () => {
	test("shows every kind once when nothing is typed", () => {
		expect(ids().sort()).toEqual([...DESIGNER_KIND_IDS].sort());
	});

	test("finds a kind by its name, whatever the case or order", () => {
		expect(ids("STATION upgrade")).toEqual(["upgrade-music"]);
		expect(ids("gravestone")).toEqual(["gravestone-message"]);
	});

	test("finds a kind by what it does", () => {
		expect(ids("sentry gun")).toEqual(["building-title"]);
	});

	test("leaves out groups without a match", () => {
		expect(kindGroups("medic call").map((group) => group.id)).toEqual([
			"sounds",
		]);
		expect(kindGroups("no such item")).toEqual([]);
	});
});
