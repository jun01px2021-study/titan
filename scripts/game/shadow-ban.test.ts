// titan-admin shadow bans (shadowban.sp, #261): source pins for the rules that
// keep them safe and unseen. Only a live answer of the API starts one, the end
// date is checked on use, damage is stopped in both hooks, and the plugin says
// nothing about it in chat, on the HUD or in a log. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SCRIPTING = join(
	import.meta.dir,
	"..",
	"..",
	"game/tf/addons/sourcemod/scripting"
);
const read = (rel: string) =>
	readFileSync(join(SCRIPTING, rel), "utf8").replaceAll("\r\n", "\n");

const SPEAKS_RE =
	/Print|Reply|Chat_|Hud|Panel|Menu|LogAction|LogMessage|LogError|LogToGame|LogToFile|TitanAPI_Emit|ShowActivity|Reg\w*Cmd/u;
const COMMENT_RE = /^\s*(?:\/\/|\/?\*).*$/gmu;
const GETTER_RE = /TitanAPI_Get/u;

/** Body of `name` (from its header to the next top-level closing brace). */
function fn(source: string, header: string): string {
	const start = source.indexOf(header);
	expect(start).toBeGreaterThan(-1);
	const end = source.indexOf("\n}\n", start);
	return source.slice(start, end);
}

describe("titan-admin shadow bans", () => {
	const source = read("titan-admin/shadowban.sp");
	const main = read("titan-admin.sp");

	test("only a live answer with an end in the future starts one", () => {
		const body = fn(source, "void ShadowBan_Read(int client)");
		expect(body.indexOf("ShadowBan_Reset(client);")).toBeLessThan(
			body.indexOf("if (!g_bApi")
		);
		expect(body).toContain("!TitanAPI_IsPlayerLoaded(client)");
		expect(body).toContain("|| TitanAPI_IsPlayerFromCache(client)");
		expect(body).toContain('"shadowBan.active", active) && active');
		expect(body).toContain("until > TitanAPI_Now()");
	});

	test("it ends by itself, and when titan-api goes away", () => {
		expect(fn(source, "static bool ShadowBan_Is(int client)")).toContain(
			"TitanAPI_Now() >= s_iShadowUntil[client]"
		);
		expect(fn(main, "public void OnLibraryRemoved(")).toContain(
			"ShadowBan_ResetAll();"
		);
		for (const forward of ["OnClientConnected", "OnClientDisconnect"]) {
			expect(fn(main, `public void ${forward}(int client)`)).toContain(
				"ShadowBan_Reset(client);"
			);
		}
	});

	test("it is read again on every load and update of the player", () => {
		expect(fn(main, "public void TitanAPI_OnPlayerLoaded(")).toContain(
			"ShadowBan_Read(client);"
		);
		expect(fn(main, "public void TitanAPI_OnPlayerSectionUpdated(")).toContain(
			"StrEqual(section, SHADOWBAN_SECTION)"
		);
	});

	test("both damage hooks stop damage to people, with no API read in them", () => {
		for (const header of [
			"public Action ShadowBan_OnTakeDamage(",
			"public Action ShadowBan_OnTakeDamageAlive(",
			"public Action ShadowBan_OnObjectDamage(",
		]) {
			const body = fn(source, header);
			expect(body).toContain("damage = 0.0;\n");
			expect(body).toContain("return Plugin_Handled;");
			expect(body).not.toMatch(GETTER_RE);
		}
	});

	test("the plugin never says a word about it", () => {
		expect(source.replaceAll(COMMENT_RE, "")).not.toMatch(SPEAKS_RE);
	});
});
