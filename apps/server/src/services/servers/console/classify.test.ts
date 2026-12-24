import { describe, expect, test } from "bun:test";

import { classifyConsoleLine } from "./classify";

const P = '"Some <b> Name<2><[U:1:123]><Red>"';

describe("kinds of console lines (titantf/titan#1748)", () => {
	test.each([
		[`L 12/24/2026 - 10:00:00: ${P} say "error: killed"`, "chat"],
		[`${P} say_team "medic"`, "chat"],
		[`${P} killed "Other<3><[U:1:4]><Blue>" with "scattergun"`, "kills"],
		[`${P} committed suicide with "world"`, "kills"],
		[`${P} connected, address "192.0.x.x"`, "joins"],
		[`${P} disconnected (reason "Client crashed")`, "joins"],
		[`${P} triggered "player_builtobject"`, "other"],
		["[SM] Exception reported: Native error", "errors"],
		["[SM] Blaming: x.smx", "errors"],
		["Unable to load map", "errors"],
		["[titan-api.smx] ready", "plugins"],
		["[global] (HK - MvM) Some Name : error, what failed?", "chat"],
		["[broadcast] to 4 players: a plugin update", "chat"],
		["[META] Loaded 12 plugins.", "plugins"],
		['rcon from "192.0.x.x": command "status"', "commands"],
		['World triggered "Round_Start"', "other"],
	])("%p is %p", (line, kind) => {
		expect(classifyConsoleLine(line).kind).toBe(kind as never);
	});

	test("the server's own date is not shown twice", () => {
		expect(
			classifyConsoleLine('L 12/24/2026 - 10:00:00: World triggered "x"').text
		).toBe('World triggered "x"');
	});
});
