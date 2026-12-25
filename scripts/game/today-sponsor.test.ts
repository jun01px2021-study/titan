// The sponsor's row in the !today menu (issue #1952): it is a row of its own
// that opens the sponsor's profile, and Calendar always opens the calendar.
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const TODAY = readFileSync(
	join(
		import.meta.dir,
		"../../game/tf/addons/sourcemod/scripting/titan-players/today.sp"
	),
	"utf8"
);
const OPENS_ROW =
	/strncmp\(info, "\/u\/", 3\) == 0\)[^{]*\{\s*Motd_OpenSite\(client, info\);\s*Today_Show\(client\);/;

/** The code of one function, from its name to the end of its body. */
const body = (name: string) => {
	const from = TODAY.indexOf(`static void ${name}(`);
	expect(from).toBeGreaterThan(0);
	return TODAY.slice(from, TODAY.indexOf("\n}\n", from));
};

describe("the sponsor in the Today menu", () => {
	test("has its own row, and Calendar is always there", () => {
		const render = body("Today_Render");
		expect(render.match(/AddItem\("calendar"/g)).toHaveLength(1);
		expect(render).toContain(
			'\tToday_AddSponsor(menu);\n\tmenu.AddItem("calendar", "Calendar");'
		);
		expect(body("Today_AddSponsor")).not.toContain('"calendar"');
	});

	test("shows only while the sponsorship is active", () => {
		expect(body("Today_AddSponsor")).toContain(
			'!TitanAPI_GetServerInt("sponsor.active", active) || active == 0'
		);
	});

	test("opens the sponsor's profile, or can't be picked", () => {
		const row = body("Today_AddSponsor");
		expect(row).toContain('"/u/%s"');
		expect(row).toContain("known ? ITEMDRAW_DEFAULT : ITEMDRAW_DISABLED");
		expect(TODAY).toMatch(OPENS_ROW);
	});
});
