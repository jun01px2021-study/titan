// The quote of the day in the !today menu (issue #195): its buffers hold the
// longest quote staff can save, no quote shows no line, and the menu's header
// keeps room for it. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DAILY_QUOTE_LIMITS } from "../../packages/contracts/src/daily-quotes";

const SCRIPTING = join(
	import.meta.dir,
	"../../game/tf/addons/sourcemod/scripting"
);
const read = (path: string) => readFileSync(join(SCRIPTING, path), "utf8");
const QUOTE = read("titan-players/today_quote.sp");
const TODAY = read("titan-players/today.sp");
const PLUGIN = read("titan-players.sp");

describe("the quote of the day in game", () => {
	test("holds the longest quote and speaker", () => {
		const { speaker, text } = DAILY_QUOTE_LIMITS;
		expect(QUOTE).toContain(`#define TODAY_QUOTE_TEXT ${text + 1}\n`);
		expect(QUOTE).toContain(`#define TODAY_QUOTE_SPEAKER ${speaker + 1}\n`);
	});

	test("shows nothing without a quote", () => {
		const check = QUOTE.indexOf('feed.IsNull("quote")');
		expect(check).toBeGreaterThan(0);
		expect(QUOTE.indexOf('feed.Get("quote")')).toBeGreaterThan(check);
	});

	test("is the last part of the menu's header", () => {
		const line = "Today_QuoteLine(feed, status, sizeof(status));";
		const at = TODAY.indexOf(line);
		expect(at).toBeGreaterThan(TODAY.indexOf("Today_TimeXpLine(feed, status"));
		expect(TODAY.indexOf('TitanMenu_SetTitle(menu, "Today"')).toBeGreaterThan(
			at
		);
		expect(PLUGIN.indexOf("titan-players/today_quote.sp")).toBeLessThan(
			PLUGIN.indexOf("titan-players/today.sp")
		);
	});
});
