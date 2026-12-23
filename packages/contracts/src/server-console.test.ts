import { describe, expect, test } from "bun:test";

import {
	CONSOLE_COMMAND_MAX,
	CONSOLE_JOBS,
	consoleCommandProblem,
	consoleCommandWarning,
	consoleLineMatches,
	isConsoleJob,
} from "./server-console";

describe("commands the console refuses (titantf/titan#1748)", () => {
	test.each([
		"",
		"   ",
		"x".repeat(CONSOLE_COMMAND_MAX + 1),
		"say hi\nquit",
		"quit",
		"say hi; quit",
		'sm_rcon "say hi; quit"',
		"_restart",
		"killserver",
		"rcon_password",
		"rcon_password hunter2",
		"sm_cvar sv_password hunter2",
		"say hi; sv_setsteamaccount ABC",
		"alias bye quit",
		"sm_rcon connect 192.0.2.1",
		"map mvm_ma_ep7_3_v3",
	])("%p", (line) => {
		expect(consoleCommandProblem(line)).toBeString();
	});

	test.each([
		"status",
		"say please do not quit",
		"sm plugins reload titan-api",
		"changelevel cp_badlands",
		"mp_timelimit 30",
	])("%p may run", (line) => {
		expect(consoleCommandProblem(line)).toBeNull();
	});

	test("a map change, a reload and a group kick ask first", () => {
		expect(consoleCommandWarning("changelevel cp_badlands")).toBeString();
		expect(consoleCommandWarning("sm plugins reload x")).toBeString();
		expect(consoleCommandWarning("sm_kick @all")).toBeString();
		expect(consoleCommandWarning("status")).toBeNull();
	});
});

describe("the common jobs", () => {
	const ENDS: Record<string, string> = {
		"Change map": "workshop/cp_badlands",
		Kick: '"#[U:1:11]" spam',
		"Reload plugin": "titan-api",
		"Run config": "titan/event.cfg",
		"Say in chat": "Restart in 5 minutes",
	};
	test.each(CONSOLE_JOBS.map((job) => job.start + ENDS[job.label]))(
		"%p may be sent by a moderator",
		(line) => {
			expect(isConsoleJob(line)).toBe(true);
			expect(consoleCommandProblem(line)).toBeNull();
		}
	);

	test("so is a look at the server", () => {
		expect(isConsoleJob("status")).toBe(true);
	});

	test.each([
		"mp_timelimit 30",
		"say hi; status",
		"sm_kick @all",
		"sm_kick  @all",
		'sm_kick " @all"',
		"sm_execcfg ../../secret.cfg",
		"sm plugins unload titan-api",
		"sm_ban x",
		'sm_rcon "status"',
	])("%p is not one", (line) => {
		expect(isConsoleJob(line)).toBe(false);
	});
});

test("filters by kind, by words and by sender", () => {
	const line = { by: "Boss", kind: "commands", text: "> status" } as const;
	expect(consoleLineMatches(line, { kinds: [], q: "" })).toBe(true);
	expect(consoleLineMatches(line, { kinds: ["chat"], q: "" })).toBe(false);
	expect(consoleLineMatches(line, { kinds: ["commands"], q: "STATUS" })).toBe(
		true
	);
	expect(consoleLineMatches(line, { kinds: [], q: "boss" })).toBe(true);
	expect(consoleLineMatches(line, { kinds: [], q: "other" })).toBe(false);
});
