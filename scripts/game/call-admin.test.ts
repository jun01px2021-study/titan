// titan-admin `!calladmin` / `!call` (call.sp, #1875): source pins. The website
// decides the waits and posts on Discord; the plugin tells the player only what
// really happened. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
	STAFF_CALL_REASON_MAX,
	STAFF_CALL_REASON_MIN,
	STAFF_CALL_TARGET_SECONDS,
	STAFF_CALL_WAIT_SECONDS,
} from "../../packages/game-contract/src/domains/server-staff-call";

const SCRIPTING = join(
	import.meta.dir,
	"..",
	"..",
	"game/tf/addons/sourcemod/scripting"
);
const read = (rel: string) =>
	readFileSync(join(SCRIPTING, rel), "utf8").replaceAll("\r\n", "\n");

const LOG_ACTION_RE = /\bLogAction\(/u;
const BODY_KEY_RE = /body\.SetString\("(?<key>\w+)"/gu;

/** Body of `name` (from its header to the next top-level closing brace). */
function fn(source: string, header: string): string {
	const start = source.indexOf(header);
	expect(start).toBeGreaterThan(-1);
	return source.slice(start, source.indexOf("\n}\n", start));
}

describe("titan-admin player calls", () => {
	const main = read("titan-admin.sp");
	const call = read("titan-admin/call.sp");
	const finish = fn(call, "static void StaffCall_Finish(");
	const answer = fn(call, "static void StaffCall_Answer(");
	const send = fn(call, "static void StaffCall_Send(");

	test("both names are player commands of the same handler", () => {
		expect(main).toContain('#include "titan-admin/call.sp"');
		expect(fn(main, "public void OnPluginStart(")).toContain(
			"StaffCall_Init();"
		);
		expect(call).toContain('RegConsoleCmd("sm_calladmin", Command_Call,');
		expect(call).toContain('RegConsoleCmd("sm_call", Command_Call,');
	});

	test("the limits are those of the website", () => {
		expect(call).toContain(`#define CALL_WAIT ${STAFF_CALL_WAIT_SECONDS}\n`);
		expect(call).toContain(
			`#define CALL_TARGET_WAIT ${STAFF_CALL_TARGET_SECONDS}\n`
		);
		expect(call).toContain(
			`#define CALL_MIN_REASON ${STAFF_CALL_REASON_MIN}\n`
		);
		// One more for the end of the string.
		expect(call).toContain(
			`#define CALL_REASON_LEN ${STAFF_CALL_REASON_MAX + 1}\n`
		);
	});

	test("the post has the fields of the contract, nothing else", () => {
		expect(call).toContain('#define CALL_ROUTE "/server/staff-call"');
		const keys = [...send.matchAll(BODY_KEY_RE)].map((m) => m.groups?.key);
		expect(keys).toEqual([
			"callerName",
			"callerSteamId",
			"map",
			"reason",
			"targetName",
			"targetSteamId",
		]);
	});

	test("no bots, no groups and not yourself; IP addresses never leave", () => {
		expect(fn(call, "static void StaffCall_ShowPlayers(")).toContain(
			"target != client && Admin_IsHuman(target)"
		);
		expect(fn(call, "public Action Command_Call(")).toContain(
			"COMMAND_FILTER_NO_MULTI | COMMAND_FILTER_NO_BOTS"
		);
		expect(send).toContain("if (client == target)");
		expect(send.indexOf("IpBans_Redact(")).toBeLessThan(
			send.indexOf("LogMessage(")
		);
	});

	test("a call that was refused tells no staff in game", () => {
		const told = finish.indexOf("StaffCall_TellStaff(");
		expect(finish.indexOf('"wait"')).toBeLessThan(told);
		expect(finish.indexOf('"duplicate"')).toBeLessThan(told);
	});

	test("only `sent` says that staff got it on Discord", () => {
		const got = answer.indexOf("Staff got your call about %s on Discord");
		expect(got).toBeGreaterThan(answer.indexOf('"sent"'));
		expect(got).toBeLessThan(answer.indexOf('"queued"'));
		expect(call).toContain('#define CALL_PAGE "titan.tf/support/report"');
		expect(answer).toContain("CALL_PAGE");
	});

	test("staff in game read it, not the caller or the player it is about", () => {
		const tell = fn(call, "static int StaffCall_TellStaff(");
		expect(tell).toContain("client == caller || client == target");
		expect(tell).toContain("ADMFLAG_GENERIC");
		// log.sp sends every LogAction to the website as a staff action.
		expect(call).not.toMatch(LOG_ACTION_RE);
	});
});
