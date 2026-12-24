// What leaves a console line before it is stored or sent (titantf/titan#1748).
// Every secret here is made up, every address is a documentation address.
import { describe, expect, test } from "bun:test";

import { CONSOLE_LINE_MAX } from "@hype/contracts/server-console";

import { cleanConsoleLine } from "./clean";

const HOOK = ["https://discord.com/api", "webhooks/123456789012345678"].join(
	"/"
);
// In parts, so the secret scan does not take them for real keys.
const LONG_KEY = ["aB3dE5gH7jK9mN1p", "Q3sT5vW7yZ9bC1dF", "3gH5jK7mN9p"].join(
	""
);
const LOGIN = btoa("user:hunter2x");
const HEX_KEY = "0123456789ABCDEF".repeat(2);

describe("secrets are removed", () => {
	const lines: [what: string, line: string, secret: string][] = [
		[
			"a setting as shown",
			'"rcon_password" = "hunter2x" ( def. "" )',
			"hunter2x",
		],
		["a setting as typed", "rcon_password hunter2x", "hunter2x"],
		["a quoted setting", 'sv_password "two words"', "two words"],
		[
			"a launch option",
			"srcds -port 27015 +rcon_password hunter2x",
			"hunter2x",
		],
		["a launch key", `+sv_setsteamaccount ${HEX_KEY} +map x`, HEX_KEY],
		["a web key option", `-authkey ${HEX_KEY}`, HEX_KEY],
		[
			"a changed setting",
			'[SM] Changed cvar "sv_password" to "hunter2x".',
			"hunter2x",
		],
		["a joined address", "connect host; password hunter2x", "hunter2x"],
		["a Steam link", "steam://connect/203.0.113.7:27015/hunter2x", "hunter2x"],
		["words", "The password is hunter2x", "hunter2x"],
		[
			"a remote command",
			'rcon from "203.0.113.7:4444": command "sv_password hunter2x"',
			"hunter2x",
		],
		[
			"an old remote command",
			'Bad Rcon: "rcon 12 "hunter2x" status"',
			"hunter2x",
		],
		["a webhook", `posting to ${HOOK}/${LONG_KEY} failed`, LONG_KEY],
		[
			"an old webhook",
			"https://discordapp.com/api/webhooks/1/abc-def_1",
			"abc-def_1",
		],
		["a cut webhook", `${HOOK}/aB3d`, "aB3d"],
		[
			"a bearer token",
			"Authorization: Bearer abc.def-123456",
			"abc.def-123456",
		],
		[
			"a signed token",
			"got eyJhbGciOi.eyJzdWIiOi.c2lnbmF0dXJl",
			"c2lnbmF0dXJl",
		],
		["a basic login", `Basic ${LOGIN}`, LOGIN],
		["a link's login", "https://bot:hunter2x@example.com/a", "hunter2x"],
		[
			"a link's key",
			"GET https://example.com/a?id=1&key=hunter2x HTTP",
			"hunter2x",
		],
		[
			"a link's token",
			"https://example.com/?access_token=hunter2x",
			"hunter2x",
		],
		["a long random key", `key loaded ${LONG_KEY}`, LONG_KEY],
		[
			"a long hex key",
			`using ${HEX_KEY.toLowerCase()} now`,
			HEX_KEY.toLowerCase(),
		],
		["a payment key", ["sk", "live", "51Habcdefgh"].join("_"), "51Habcdefgh"],
		["a code host key", ["ghp", "abcdefgh1234"].join("_"), "abcdefgh1234"],
		["an api key", "api_key: hunter2x", "hunter2x"],
		["an ini line", '"titan_api_token"\t\t"hunter2x"', "hunter2x"],
	];
	for (const [what, line, secret] of lines) {
		test(what, () => {
			const clean = cleanConsoleLine(line);
			expect(clean).not.toContain(secret);
			expect(clean).toContain("••••");
		});
	}

	test("the name of the setting stays", () => {
		expect(cleanConsoleLine("rcon_password hunter2x")).toBe(
			"rcon_password ••••"
		);
		expect(cleanConsoleLine('"sv_password" = "x" ( def. "" )')).toBe(
			'"sv_password" = •••• ( def. "" )'
		);
	});

	test("cleaning twice changes nothing", () => {
		for (const [, line] of lines) {
			const once = cleanConsoleLine(line);
			expect(cleanConsoleLine(once)).toBe(once);
		}
	});
});

describe("player addresses are masked", () => {
	test("IPv4, with and without a port", () => {
		expect(
			cleanConsoleLine(
				'"A<2><[U:1:123]><>" connected, address "203.0.113.45:27005"'
			)
		).toBe('"A<2><[U:1:123]><>" connected, address "203.0.x.x:27005"');
		expect(cleanConsoleLine("(198.51.100.9)")).toBe("(198.51.x.x)");
		expect(cleanConsoleLine("ip=198.51.100.9,198.51.100.10")).toBe(
			"ip=198.51.x.x,198.51.x.x"
		);
		expect(cleanConsoleLine("a.198.51.100.9.b")).not.toContain("100.9");
	});

	test("a player's text that looks like a plugin row", () => {
		expect(cleanConsoleLine('"Ann" say "x" (203.0.113.45) by me')).toContain(
			"203.0.x.x"
		);
	});

	test("IPv6", () => {
		expect(cleanConsoleLine("from 2001:db8:1:2:3:4:5:6 now")).toBe(
			"from 2001:db8:x:x now"
		);
		expect(cleanConsoleLine("from [2001:db8::7]:27005")).toBe(
			"from [2001:db8:x:x]:27005"
		);
		expect(cleanConsoleLine("::ffff:203.0.113.45")).toBe("::ffff:203.0.x.x");
	});

	test("this machine and versions stay", () => {
		for (const line of [
			"listening on 127.0.0.1:27015",
			"bound to 0.0.0.0:27020",
			"SourceMod Version: 1.12.0.7177",
			"titan-server version 3.1.0.1 loaded",
			"titan-server v3.1.0.1",
			'  35 "Titan Items" (3.2.1.769) by Titan',
			'  07 <Disabled> "Titan Items" (3.2.1.769) by Titan',
		]) {
			expect(cleanConsoleLine(line)).toBe(line);
		}
	});
});

describe("ordinary lines stay as they are", () => {
	for (const line of [
		'"Ann<3><[U:1:22202]><Red>" say "gg, see you at 10:00:00"',
		'"Ann<3><[U:1:22202]><Red>" killed "Bo<4><[U:1:33]><Blue>" with "scattergun" (attacker_position "-1 2 3")',
		"[SM] Loaded plugin titan-chat.smx",
		"Changelevel to koth_viaduct_pro7_with_a_very_long_name_indeed_b12",
		"[SM] Exception reported: Array index out-of-bounds (index 3, limit 3)",
		"keyboard, monkey, passport",
		'  14 "Basic Commands" (1.12.0) by AlliedModders LLC',
	]) {
		test(line.slice(0, 30), () => {
			expect(cleanConsoleLine(line)).toBe(line);
		});
	}

	test("colour codes and control characters go", () => {
		expect(
			cleanConsoleLine("\u0007FF00AAhi \u0001there\u0003\u001b[0m\r")
		).toBe("hi there");
	});

	test("a long line is cut, never in the middle of a secret", () => {
		const long = `${"a ".repeat(CONSOLE_LINE_MAX)}`;
		expect(cleanConsoleLine(long).length).toBeLessThanOrEqual(CONSOLE_LINE_MAX);
		const late = `${"b".repeat(CONSOLE_LINE_MAX - 8)} rcon_password hunter2x`;
		expect(cleanConsoleLine(late)).not.toContain("hunter");
	});

	test("a hostile line is quick", () => {
		const started = performance.now();
		for (const bad of ["a.", "_", "1.", "f:", "password ", "eyJ"]) {
			cleanConsoleLine(bad.repeat(2000));
		}
		expect(performance.now() - started).toBeLessThan(1000);
	});
});
