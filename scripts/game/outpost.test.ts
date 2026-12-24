// biome-ignore-all lint/performance/useTopLevelRegex: each pattern is used once, next to the rule it pins
// The Outpost in game (#1372, #1379): the menus and `!trade` of titan-items and
// the trade ads. There is no SourcePawn VM in CI, so these are source
// pins, as in parity.test.ts; the answers of the API are tested in
// apps/server/src/services/game/outpost.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
	OutpostAd,
	OutpostAdBody,
	OutpostListItem,
	OutpostListingResponse,
	OutpostListQuery,
} from "../../packages/game-contract/src";

const SCRIPTING = join(
	import.meta.dir,
	"../../game/tf/addons/sourcemod/scripting"
);
const read = (path: string) => readFileSync(join(SCRIPTING, path), "utf8");

const main = read("titan-items.sp");
const list = read("titan-items/outpost.sp");
const details = read("titan-items/outpost_details.sp");
const ads = read("titan-items/outpost_ads.sp");
const search = read("include/titan/search.inc");

const define = (source: string, name: string): string =>
	source.match(new RegExp(`#define ${name} "?([\\d.]+)`, "u"))?.[1] ?? "";

describe("!outpost", () => {
	test("opens from its command, the store hub and !today", () => {
		expect(list).toContain('RegConsoleCmd("sm_outpost", Command_Outpost');
		expect(read("titan-items/store.sp")).toContain("|sm_outpost|");
		const today = read("titan-players/today.sp");
		expect(today).toContain('AddItem("outpost"');
		expect(today).toContain('FakeClientCommand(client, "sm_outpost")');
	});

	test("asks only what the API accepts", () => {
		const query = {
			here: "1",
			item: "a".repeat(Number(define(search, "TITAN_SEARCH_LEN")) - 1),
			kind: "tf2",
			limit: "5",
			name: "a".repeat(Number(define(details, "OUTPOST_ASKED_LEN")) - 1),
			width: define(list, "OUTPOST_WIDTH"),
		};
		expect(OutpostListQuery.safeParse(query).success).toBe(true);
		// The menu draws as many rows as the API sends without a limit.
		expect(String(OutpostListQuery.parse({}).limit)).toBe(
			define(list, "OUTPOST_ROWS")
		);
	});

	test("<item> searches the listings, and a filter shows them all again", () => {
		expect(list).toContain('query.SetString("item", g_Outpost[client].item)');
		// A filter word is no item, and picking a filter ends the search.
		expect(list).toContain("typed[0] = '\\0'; // a filter word is no item");
		expect(list).toContain(
			"Outpost_Browse(client, view_as<OutpostFilter>(item));"
		);
	});

	test("reads fields the API sends", () => {
		const sent = new Set([
			...Object.keys(OutpostListItem.shape),
			...Object.keys(OutpostAd.shape),
			...Object.keys(OutpostListingResponse.shape),
		]);
		for (const source of [list, details, ads]) {
			const names = source.matchAll(
				/\b(?:listing|row)\.Get(?:String|Int|Bool)?\("(\w+)"/gu
			);
			for (const [, name = ""] of names) {
				expect([...sent, "name", "price", "quantity"]).toContain(name);
			}
		}
	});

	test("every line of the details has its action", () => {
		const drawn = details.matchAll(
			/OutpostDetails_Item\(client, panel, key, (OutpostDo_\w+)/gu
		);
		const actions = [...drawn].map(([, action]) => action);
		expect(actions).toEqual([
			"OutpostDo_Page",
			"OutpostDo_Offer",
			"OutpostDo_Profile",
			"OutpostDo_Request",
		]);
		for (const action of actions) {
			expect(details).toContain(`chosen == ${action}`);
		}
	});
});

describe("!trade", () => {
	test("<name> asks for a player here first, then for that name anywhere", () => {
		expect(details).toContain('SetString(byName ? "name" : "trader", trader)');
		expect(details).toContain("OutpostDetails_Newest(client, name, true)");
		// It says nothing about "no matching client": the trader may be elsewhere.
		expect(details).not.toContain("FindTarget(");
	});

	test("opens the latest ad; trade requests keep their other names", () => {
		expect(details).toContain('RegConsoleCmd("sm_trade", Command_Trade,');
		expect(details).toContain("OutpostAds_Last(ref, sizeof(ref))");
		const requests = read("titan-items/trade.sp");
		expect(requests).not.toContain('"sm_trade"');
		expect(requests).toContain('"sm_to"');
		expect(read("titan-players/help_text.sp")).toContain('"cmd:sm_to"');
	});
});

describe("trade ads", () => {
	test("are limited per server and per trader, longer without Titan+", () => {
		expect(ads).toContain('CreateConVar("titan_items_ad_gap", "300"');
		expect(ads).toContain('CreateConVar("titan_items_ad_player_gap", "1800"');
		expect(ads).toContain("g_iServerAdNext = now + g_cvAdGap.IntValue");
		expect(ads).toContain("(plus ? gap : gap * OUTPOST_AD_FREE_GAPS)");
		expect(Number(define(ads, "OUTPOST_AD_FREE_GAPS"))).toBeGreaterThan(1);
		expect(main).toContain("OutpostAds_OnMapStart();");
	});

	test("are picked by the website, from what the server sends", () => {
		expect(ads).toContain('#define OUTPOST_AD_ROUTE "/outpost/ad"');
		const sent = [...ads.matchAll(/\bbody\.Set(?:String|Int)?\("(\w+)"/gu)].map(
			([, key]) => key ?? ""
		);
		expect(sent.sort()).toEqual(Object.keys(OutpostAdBody.shape).sort());
		const skip = Array.from(
			{ length: Number(define(ads, "OUTPOST_AD_SKIP_MAX")) },
			() => "76561198000000411"
		);
		expect(OutpostAdBody.safeParse({ last: "", room: 165, skip }).success).toBe(
			true
		);
	});

	test("reach the players who left the setting on and have no block with the trader", () => {
		expect(ads).toContain('TitanAPI_GetSetting(client, "tradeAds", on)');
		expect(ads).toContain("OutpostAds_Wanted(viewer)");
		expect(ads).toContain('listing.Get("hideFrom")');
		// Gagged on this server only: the website cannot know it.
		expect(ads).toContain("BaseComm_IsClientGagged(client)");
	});

	test("keep the name loadout: colours go before letters", () => {
		expect(ads).toContain('GetString("styledName"');
		expect(ads).toContain("Titan_FitStyled(line, room + 1)");
		expect(ads).toContain("!StrEqual(letters, kept)");
	});
});
