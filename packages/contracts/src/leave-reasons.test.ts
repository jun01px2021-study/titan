import { describe, expect, test } from "bun:test";

import { leaveReasonOf, leaveReasonText } from "./leave-reasons";

describe("why a player left (titantf/titan#1569)", () => {
	test("what the servers really say becomes a short plain reason", () => {
		const said = {
			"[StAC] Your interp was out of bounds": "kicked",
			"Client left game (Steam auth ticket has been canceled)": "closed",
			"Client's map differs from the server's": "map",
			"Disconnect by user.": "quit",
			"Kicked by a player vote (wait: 300 sec)": "kicked",
			"Kiwi timed out": "lost",
			"Lost connection": "lost",
			"Map is missing": "map",
			"The last 2 slots are reserved for Titan+ and staff.": "full",
			"The last slot is reserved for Titan+ and staff.": "full",
			"This connection is banned from Titan.": "banned",
			"You are banned from Titan (forever): a note": "banned",
			"You were kicked for being AFK": "afk",
		} as const;
		for (const [raw, reason] of Object.entries(said)) {
			expect(`${raw}: ${leaveReasonOf(raw)}`).toBe(`${raw}: ${reason}`);
		}
	});

	test("a player's name never decides it", () => {
		expect(leaveReasonOf("You are banned timed out")).toBe("lost");
	});

	test("anything else has no reason, and is never repeated", () => {
		expect(leaveReasonOf("Processing time exceeded")).toBeUndefined();
		expect(leaveReasonOf("")).toBeUndefined();
		expect(leaveReasonText("lost")).toBe(" (lost connection)");
		expect(leaveReasonText("Kiwi was rude")).toBe("");
		expect(leaveReasonText("toString")).toBe("");
		expect(leaveReasonText(undefined)).toBe("");
	});
});
