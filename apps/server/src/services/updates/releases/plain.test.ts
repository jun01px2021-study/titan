// The day's release notes in words for players (#1962).
//   cd apps/server && bun test src/services/updates/releases/plain.test.ts
import { describe, expect, test } from "bun:test";

import {
	MAX_LAUNCHER,
	MAX_NEW,
	plainBody,
	plainNotes,
	plainSummary,
	playerLine,
} from "./plain";

const plugins = (...lines: string[]) => ({
	body: [
		"Built from b1550e9c5993da1dcb755c090a1f4e413177b70a with SourceMod.",
		"",
		"## Changes since plugins-v3.2.2.969",
		...lines.map((line) => `- ${line} (b1550e9c5)`),
	].join("\n"),
	tag: "plugins-v3.2.2.970",
});

describe("a line of the release notes", () => {
	test("loses the marks of the project and names its part of the site", () => {
		expect(
			playerLine(
				"fix(mvm): waves past wave 100 are saved (Refs #1962) (cbc4cf8d1)"
			)
		).toEqual({
			fix: true,
			text: "MvM: waves past wave 100 are saved",
			topic: "MvM",
		});
		expect(
			playerLine("feat(web): Chat and Messages share one sidebar")?.text
		).toBe("Chat and Messages share one sidebar");
		expect(playerLine("Egypt Sandstorm is in the shop")).toMatchObject({
			fix: false,
			text: "Egypt Sandstorm is in the shop",
		});
	});

	test("is left out when it is work inside the project", () => {
		for (const line of [
			"test(web): the contest page waits for the winner",
			"docs(game): the game page names the pets address",
			"chore: tidy the list of pets",
			"fix(ci): the big machines start again",
			"fix(web): server and shop pages load without zod again",
			"fix(game): titan-chat compiles again",
			"feat(admin): one page for every report",
			"Moderation activity: root can accept a staff follow up",
			"feat(legends): robots hunt players, off until the server is ready",
			"Launcher: a new look for the player card",
		]) {
			expect([line, playerLine(line)]).toEqual([line, null]);
		}
	});

	test("never points at a hole that was closed", () => {
		for (const line of [
			"fix(shop): an exploit that gave free gems is closed",
			"fix(trade): an item could be given twice",
			"Trades: nobody can bypass the waiting time any more",
		]) {
			expect([line, playerLine(line)]).toEqual([line, null]);
		}
	});
});

describe("a day of releases", () => {
	test("new things, fixes and the launcher each have their part", () => {
		const notes = plainNotes([
			plugins(
				"feat(game): !cart is a menu to pay in game",
				"fix(game): held points still show after a map change"
			),
			{
				body: "# Titan Launcher 0.2.36\n\n- Site themes: the launcher wears yours. It follows the site at once.",
				tag: "desktop-v0.2.36",
			},
		]);
		expect(notes).toEqual({
			added: ["!cart is a menu to pay in game"],
			fixed: ["Held points still show after a map change"],
			launcher: ["Site themes: the launcher wears yours"],
			more: 0,
		});
		expect(plainBody(notes)).toBe(
			[
				"## New",
				"- \\!cart is a menu to pay in game",
				"## Fixed",
				"- Held points still show after a map change",
				"## Titan Launcher",
				"- Site themes: the launcher wears yours",
			].join("\n\n")
		);
		expect(plainSummary(notes)).toBe(
			"!cart is a menu to pay in game. Site themes: the launcher wears yours. And 1 more."
		);
	});

	test("a line in two releases counts once, an undone one not at all", () => {
		const line = "feat(shop): gift cards for your friends";
		expect(plainNotes([plugins(line), plugins(line)]).added).toHaveLength(1);
		expect(
			plainNotes([plugins(`Revert "${line}"`), plugins(line)]).added
		).toEqual([]);
	});

	test("a busy day stays short and says how much more there is", () => {
		const many = Array.from(
			{ length: 30 },
			(_, i) => `feat(shop): hat number ${i} for your class`
		);
		const notes = plainNotes([
			plugins(...many),
			{
				body: many.map((_, i) => `- Launcher change number ${i}`).join("\n"),
				tag: "desktop-v0.2.36",
			},
		]);
		expect(notes.added).toHaveLength(MAX_NEW);
		expect(notes.launcher).toHaveLength(MAX_LAUNCHER);
		expect(notes.more).toBe(60 - MAX_NEW - MAX_LAUNCHER);
		expect(plainBody(notes)).toEndWith(`And ${notes.more} smaller changes.`);
	});

	test("other releases, such as game files, say nothing", () => {
		expect(
			plainNotes([
				{ body: "- New meshes for a map", tag: "content-20261224-x" },
			])
		).toEqual({ added: [], fixed: [], launcher: [], more: 0 });
	});
});
