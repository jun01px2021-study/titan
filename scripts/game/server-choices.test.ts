// Seven choices that game servers kept for themselves follow the account (issues
// #1828 and #668, game/tf/addons/sourcemod/scripting/titan-cosmetics/server_choices.sp):
// the plugins' own cookies mean what this file says, an old choice of a server
// goes to the account before the account may overwrite it, and `!pitch` uses the
// steps of the one settings list. Source pins. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PLAYER_SETTINGS } from "../../packages/contracts/src/player-settings";

const QUOTED = /"([^"]*)"/gu;
const GAME = join(import.meta.dir, "..", "..", "game");
const read = (...path: string[]): string =>
	readFileSync(join(GAME, ...path), "utf8").replaceAll("\r\n", "\n");
const scripting = (...path: string[]): string =>
	read("tf", "addons", "sourcemod", "scripting", ...path);

const MAIN = scripting("titan-cosmetics.sp");
const CHOICES = scripting("titan-cosmetics", "choices.sp");
const SERVER = scripting("titan-cosmetics", "server_choices.sp");
const ZOMBIE = scripting("titan-cosmetics", "zombie.sp");

/** The text of a function, up to the brace that closes it at column 0. */
function body(source: string, signature: string): string {
	const start = source.indexOf(signature);
	const end = source.indexOf("\n}", start);
	if (start < 0 || end < 0) {
		throw new Error(`missing ${signature}`);
	}
	return source.slice(start, end);
}

/** The texts of a one-line `static const char name[..][] = { ... };`. */
function row(name: string): string[] {
	const line = SERVER.split("\n").find((text) =>
		text.startsWith(`static const char ${name}[`)
	);
	return [...(line ?? "").matchAll(QUOTED)].map(([, text]) => text ?? "");
}

const setting = (key: string) =>
	PLAYER_SETTINGS.find((entry) => entry.key === key);

describe("choices of game servers on the account (#1828)", () => {
	test("all six are settings, as nobody chose them", () => {
		const defaults = {
			amplifier: false,
			engineerPads: false,
			maHints: true,
			tradeChat: true,
			voicePitch: 100,
			zombieSkin: false,
		};
		for (const [key, value] of Object.entries(defaults)) {
			expect(setting(key)).toMatchObject({
				access: "everyone",
				default: value,
			});
		}
	});

	test("the trail gun is a Titan+ setting, on until it is turned off (#668)", () => {
		expect(setting("trailGun")).toMatchObject({
			access: "plus",
			default: true,
			section: "items",
		});
	});

	test("the saved values are the ones the plugins write", () => {
		expect(row("s_sServerKeys")).toEqual([
			"tradeChat",
			"engineerPads",
			"maHints",
			"trailGun",
		]);
		expect(row("s_sServerOn")).toEqual(["off", "1", "0", "on"]);
		expect(row("s_sServerOff")).toEqual(["on", "0", "1", "off"]);
		expect(CHOICES).toContain(
			'"tradechat", "engipads_toggle", "titan_mvm_guide_off", "titan_trailgun"'
		);
		const chat = read("server", "plugins", "tradechat.sp");
		expect(chat).toContain('new Cookie("tradechat"');
		expect(chat).toContain('g_bHidden[client] ? "on" : "off"');
		expect(read("server", "plugins", "engipads.sp")).toContain(
			'RegClientCookie("engipads_toggle"'
		);
		const guide = scripting("titan-mvm", "guide.sp");
		expect(guide).toContain('new Cookie("titan_mvm_guide_off"');
		expect(guide).toContain('s_hGuideOff.Set(client, off ? "1" : "0")');
		const gun = scripting("titan-plus", "trailgun.sp");
		expect(gun).toContain('new Cookie("titan_trailgun"');
		expect(gun).toContain('choice == TrailGun_Off ? "off" : "on"');
	});

	test("the first launch of the trail gun does not count as a choice (#668)", () => {
		expect(body(SERVER, "static int ServerChoices_Old(")).toContain(
			"saved = !on || s_iServerOld[row] != Old_TrailGun;"
		);
	});

	test("a pick is saved at once, for a player who leaves right after it (#668)", () => {
		const save = body(
			scripting("include", "titan", "common", "setting.inc"),
			"stock void Titan_SaveSetting("
		);
		// An API without the setting, or an account that is not loaded, gets nothing.
		expect(
			save.indexOf("TitanAPI_GetSetting(client, key, saved)")
		).toBeLessThan(
			save.indexOf("TitanAPI_SetSetting(client, key, on ? 1 : 0)")
		);
		const picks = [
			[
				read("server", "plugins", "engipads", "util.sp"),
				'Titan_SaveSetting(iClient, "engineerPads", bEnabled)',
			],
			[
				read("server", "plugins", "tradechat.sp"),
				'Titan_SaveSetting(client, "tradeChat", !g_bHidden[client])',
			],
			[
				scripting("titan-mvm", "guide.sp"),
				'Titan_SaveSetting(client, "maHints", !off)',
			],
			[
				scripting("titan-plus", "trailgun.sp"),
				'Titan_SaveSetting(client, "trailGun", on)',
			],
		];
		for (const [plugin, call] of picks) {
			expect(plugin).toContain(call ?? "");
		}
	});

	test("the plugins read a value from the account without a restart", () => {
		expect(row("s_sServerPlugins")).toEqual([
			"tradechat.smx",
			"",
			"titan-mvm.smx",
			"titan-plus.smx",
		]);
		expect(
			body(
				scripting("titan-plus", "trailgun.sp"),
				"public void OnClientCookiesCached("
			)
		).toContain("s_Choice[client] = TrailGun_Unknown");
	});

	test("an old choice is sent before the account may overwrite it", () => {
		const update = body(CHOICES, "void Choices_Update(");
		expect(update.indexOf("Choices_Carry(client)")).toBeLessThan(
			update.indexOf("ServerChoices_Sync(client)")
		);
		expect(update.indexOf("s_iCarrying[client] == 0")).toBeLessThan(
			update.indexOf("ServerChoices_Sync(client)")
		);
		// Not behind the older marker, which players of today already have.
		expect(body(CHOICES, "static void Choices_Carry(")).toContain(
			"ServerChoices_Carry(client, sent, sizeof(sent))"
		);
		const carry = body(SERVER, "void ServerChoices_Carry(");
		expect(carry).toContain("!Choices_Get(client, s_sServerKeys[row]");
		expect(carry).toContain("Choices_OldTime(client, s_iServerOld[row])");
		expect(carry.indexOf("!Choices_Send(")).toBeLessThan(
			carry.indexOf("carried |= 1 << row")
		);
		expect(body(SERVER, "void ServerChoices_Sync(")).toContain(
			"(s_iServerCarried[client] & (1 << row)) == 0"
		);
	});

	test("every load and change reaches the zombie skin and the voice", () => {
		const update = body(CHOICES, "void Choices_Update(");
		expect(update).toContain("Zombie_Sync(client)");
		expect(update).toContain("Pitch_Sync(client)");
		expect(body(MAIN, "public void OnClientDisconnect(")).toContain(
			"Choices_Reset(client)"
		);
		expect(body(CHOICES, "void Choices_Reset(")).toContain(
			"ServerChoices_Reset(client)"
		);
		const command = body(ZOMBIE, "public Action Command_Zombie(");
		expect(command.indexOf("Zombie_Set(client, on)")).toBeLessThan(
			command.indexOf("TitanAPI_SetSetting(")
		);
	});

	test("!pitch has normal among its steps and does not answer itself", () => {
		const pitch = setting("voicePitch");
		const steps = pitch?.type === "choice" ? pitch.options : [];
		expect(steps.map(({ value }) => value)).toContain(100);
		expect(SERVER).toContain("#define PITCH_NORMAL 100");
		expect(body(SERVER, "public Action Listener_Pitch(")).toContain(
			"s_bPitchGiving || !Choices_TakesOver(client, PITCH_KEY)"
		);
		const give = body(SERVER, "static void Pitch_Give(");
		expect(give.indexOf("s_bPitchGiving = true")).toBeLessThan(
			give.indexOf("FakeClientCommand(")
		);
		expect(
			body(
				scripting("titan-players", "settings.sp"),
				"static bool Settings_OpenChoice("
			)
		).toContain('StrEqual(key, "voicePitch")');
	});

	test("the load line names all six", () => {
		expect(body(SERVER, "bool ServerChoices_Describe(")).toContain(
			"tradechat=%d pads=%d hints=%d amplifier=%d zombie=%d pitch=%d"
		);
		expect(body(CHOICES, "static void Choices_LogLoaded(")).toContain(
			"ServerChoices_Describe(client, more, sizeof(more))"
		);
	});
});
