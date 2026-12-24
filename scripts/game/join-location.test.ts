// Join Location (#304): titan-players names the item's place instead of the
// country in the line that says a player joined. Source pins; the rules of
// the text are tested in item-effects.test.ts. `bun run game:test`.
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

describe("Join Location in titan-players", () => {
	const connect = read("titan-players/connect.sp");
	const main = read("titan-players.sp");

	test("the item goes first, the country is what is left without one", () => {
		const start = connect.indexOf("static void Connect_Place(");
		expect(start).toBeGreaterThan(-1);
		const place = connect.slice(start, connect.indexOf("\n}\n", start));
		const item = place.indexOf("TITAN_FX_SLOT_JOINLOCATION");
		expect(item).toBeGreaterThan(-1);
		expect(place.indexOf("Connect_Country(")).toBeGreaterThan(item);
		expect(connect.split("Connect_Country(client").length).toBe(2);
	});

	test("the line shows that place", () => {
		expect(connect).toContain("Connect_Place(client, place, sizeof(place));");
		expect(connect).toContain("joined from %s%s");
		expect(connect).toContain("rankGlobal, place, favourite);");
	});

	test("the plugin reads text items", () => {
		expect(main).toContain("#include <titan/item-effects>");
	});
});
