/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { launcherReleases, listReleases, parseNotes } from "./launcher-notes";

const release = (version: string, ...lines: string[]) => ({
	notes: parseNotes(lines.map((line) => `- ${line}`).join("\n")),
	version,
});

describe("launcher release notes", () => {
	test("bullets, with a second level under the line above", () => {
		expect(
			parseNotes("# Titan Launcher 1.0.0\n\n- One\n- Two\n  - Part\r\n")
		).toEqual([
			{ details: [], text: "One" },
			{ details: ["Part"], text: "Two" },
		]);
	});

	test("newest first by number, not by letter", () => {
		const versions = listReleases([
			release("0.2.9", "a"),
			release("0.2.10", "b"),
			release("0.1.9", "c"),
		]).map((r) => r.version);
		expect(versions).toEqual(["0.2.10", "0.2.9", "0.1.9"]);
	});

	test("a version the next one repeats in full is not listed", () => {
		const versions = listReleases([
			release("0.2.3", "a", "b", "c"),
			release("0.2.2", "a", "b"),
			release("0.2.1", "a", "x"),
		]).map((r) => r.version);
		expect(versions).toEqual(["0.2.3", "0.2.1"]);
	});

	test("every file in the repository gives at least one line", () => {
		const releases = launcherReleases();
		expect(releases.length).toBeGreaterThan(30);
		for (const { notes, version } of releases) {
			expect([version, notes.length > 0]).toEqual([version, true]);
		}
	});
});
