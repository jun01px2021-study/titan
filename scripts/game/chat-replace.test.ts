// Chat replacements (#177): the game swaps words with the same modes and sizes
// as the website, in every line it draws and before anything colours it, and
// keeps the typed line for the logs. `bun run game:test`. How a rule matches is
// tested in tests/test-titan-chat-replace.sp and packages/contracts.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
	CHAT_REPLACE_LIMITS,
	CHAT_REPLACE_MODES,
} from "../../packages/contracts/src/chat-replace";

const CHAT = join(
	import.meta.dir,
	"../../game/tf/addons/sourcemod/scripting/titan-chat"
);
const source = (name: string) => readFileSync(join(CHAT, name), "utf8");
const PURE = source("replace-pure.sp");
const LOAD = source("replace.sp");
const SAY = source("say.sp");

const size = (name: string) =>
	Number(new RegExp(`#define ${name}\\s+(\\d+)`).exec(PURE)?.[1]);

/** The body of a top-level function. */
function body(text: string, name: string): string {
	const start = text.indexOf(` ${name}(`);
	const end = text.indexOf("\n}", start);
	if (start < 0 || end < 0) {
		throw new Error(`no ${name}`);
	}
	return text.slice(start, end);
}

describe("chat replacements in game", () => {
	test("take the texts and rules the website allows", () => {
		// One byte more for the end of the text.
		expect(size("REPLACE_PATTERN_SIZE")).toBe(CHAT_REPLACE_LIMITS.pattern + 1);
		expect(size("REPLACE_TEXT_SIZE")).toBe(CHAT_REPLACE_LIMITS.replacement + 1);
		expect(size("REPLACE_RULES_MAX")).toBe(CHAT_REPLACE_LIMITS.rules);
		const globals = source("globals.sp");
		expect(globals).toContain(
			`#define CHAT_MAX_MESSAGE ${size("REPLACE_LINE_SIZE")}`
		);
		const modes = body(PURE, "Replace_Mode");
		for (const mode of CHAT_REPLACE_MODES) {
			expect(modes).toContain(`"${mode}"`);
		}
	});

	test("read the fields of the server section", () => {
		for (const field of ["mode", "pattern", "replacement"]) {
			expect(LOAD).toContain(`"chatReplace.rules.%d.${field}"`);
		}
		expect(LOAD).toContain('"chatReplace.rev"');
		expect(body(source("cache.sp"), "Cache_LoadServer")).toContain(
			"Replace_Load();"
		);
	});

	test("run before the line gets colours, and leave the typed line alone", () => {
		const draw = body(SAY, "Say_FormatStyled");
		const swap = draw.indexOf("Replace_Apply(message,");
		expect(swap).toBeGreaterThan(draw.indexOf("Rainbow_StripMarks(message)"));
		expect(swap).toBeLessThan(draw.indexOf("Mentions_Apply("));
		expect(swap).toBeLessThan(draw.indexOf("Chat_ApplyColorEscapes("));
		expect(SAY.split("Replace_Apply(")).toHaveLength(2);
		expect(body(SAY, "Listener_Say")).toContain("Say_Log(client, message,");
	});
});
