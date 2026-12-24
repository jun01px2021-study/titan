import { describe, expect, test } from "bun:test";

import {
	assignText,
	draftChanges,
	fillFromReport,
	serverPill,
	type TemplateDraft,
	togglePack,
} from "./template-draft";

const saved: TemplateDraft = {
	description: "",
	name: "MvM",
	packIds: ["a", "b"],
	plugins: [{ name: "titan-mvm", on: true }],
	poolId: null,
	settings: [{ name: "mp_timelimit", value: "30" }],
};

describe("draftChanges", () => {
	test("sends only what changed", () => {
		expect(draftChanges(saved, saved)).toEqual({});
		expect(draftChanges({ ...saved, name: " MvM 2 " }, saved)).toEqual({
			name: "MvM 2",
		});
		expect(draftChanges({ ...saved, poolId: "p" }, saved)).toEqual({
			poolId: "p",
		});
	});

	test("the order of the packs is not a change", () => {
		const reordered = { ...saved, packIds: ["b", "a"] };
		expect(draftChanges(reordered, saved)).toEqual({});
		expect(draftChanges(togglePack(saved, "a", false), saved)).toEqual({
			packIds: ["b"],
		});
	});
});

describe("fillFromReport", () => {
	test("adds every reported file as on, once, without .smx", () => {
		const { added, part } = fillFromReport(saved, [
			{ file: "titan-mvm.smx", status: "running" },
			{ file: "funcommands.smx", status: "failed" },
			{ file: "disabled/prophunt.smx", status: "disabled" },
			{ file: "gone.smx", status: null },
		]);
		expect(added).toBe(2);
		expect(part.plugins).toEqual([
			{ name: "titan-mvm", on: true },
			{ name: "funcommands", on: true },
			{ name: "disabled/prophunt", on: true },
		]);
	});

	test("keeps a file the template has off", () => {
		const off = { ...saved, plugins: [{ name: "titan-mvm", on: false }] };
		const { added, part } = fillFromReport(off, [
			{ file: "titan-mvm.smx", status: "running" },
		]);
		expect(added).toBe(0);
		expect(part.plugins).toEqual(off.plugins);
	});
});

describe("serverPill", () => {
	const template = { id: "t1", revision: 4 };
	const server = {
		reportedAt: "2026-12-01T00:00:00.000Z",
		reportedTemplateId: "t1",
		reportedTemplateRevision: 4,
	};

	test("running, pending and no report", () => {
		expect(serverPill(server, template)).toEqual({
			label: "Running version 4",
			tone: "good",
		});
		const older = { ...server, reportedTemplateRevision: 3 };
		expect(serverPill(older, template)).toEqual({
			label: "Version 4 at next map change",
			tone: "wait",
		});
		expect(serverPill({ ...server, reportedAt: null }, template)).toEqual({
			label: "No report yet",
			tone: "neutral",
		});
	});
});

test("assignText says a server moves off its old template", () => {
	expect(assignText(2, 1, 0)).toStartWith(
		"2 servers start to use this template. 1 of them leaves the template it is on now."
	);
});
