// Chat bubbles show above the head only, to who is near (titantf/titan#1776):
// source pins of titan-chat's side. What the site does with the phrase is
// tested in apps/server/src/services/game/players-chat/events.test.ts.
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const DIR = join(
	import.meta.dir,
	"../../game/tf/addons/sourcemod/scripting/titan-chat"
);
const read = (name: string) =>
	readFileSync(join(DIR, name), "utf8").replaceAll("\r\n", "\n");

const bubbles = read("bubbles.sp");
const body = (source: string, signature: string) => {
	const start = source.indexOf(signature);
	expect(start).toBeGreaterThan(-1);
	return source.slice(start, source.indexOf("\n}\n", start));
};

describe("chat bubbles in titan-chat", () => {
	test("a phrase is logged as a bubble and never printed in chat", () => {
		for (const printed of ["Say_Broadcast", "Say_Deliver", "Chat_SendRaw"]) {
			expect(bubbles).not.toContain(printed);
		}
		expect(body(bubbles, "void Bubbles_Use(")).toContain(
			"Say_Log(client, g_sBubble[client][slot], false, teamOnly, _, _, true);"
		);
		expect(body(read("say.sp"), "void Say_Log(")).toContain(
			'payload.SetBool("bubble", bubble);'
		);
	});

	test("it follows who is near, for the time that is left", () => {
		const update = body(bubbles, "static void Bubbles_Update(");
		expect(update).toContain("if (sees == g_bBubbleSeen[speaker][viewer])");
		expect(update).toContain("Bubbles_Show(speaker, viewer);");
		expect(update).toContain("Bubbles_Hide(speaker, viewer);");
		expect(body(bubbles, "static void Bubbles_Show(")).toContain(
			'event.SetFloat("lifetime", g_fBubbleUntil[speaker] - GetGameTime());'
		);
	});

	test("the look around stops with the last bubble", () => {
		const check = body(bubbles, "public Action Timer_BubbleCheck(");
		expect(check).toContain("g_hBubbleCheck = null;");
		expect(check).toContain("return Plugin_Stop;");
	});

	test("a speaker who hides keeps the bubble for their own team (#1446)", () => {
		const hides = body(bubbles, "void Bubbles_OnConditionAdded(");
		expect(hides).toContain("g_bBubbleTeamOnly[client] = true;");
		expect(hides).toContain("Bubbles_Update(client);");
		expect(body(bubbles, "static bool Bubbles_CanSee(")).toContain(
			"g_bBubbleTeamOnly[speaker] && GetClientTeam(viewer) != GetClientTeam(speaker)"
		);
	});
});
