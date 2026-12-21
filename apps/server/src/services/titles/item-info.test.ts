// Title items get their quality and description (#1281): what the backfill
// changes on each title item, and what it leaves alone.
import { describe, expect, test } from "bun:test";
import { SERVER_TEST_DB_URL } from "../../testing/db";
import type { TitleItemRow } from "./item-info";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const { itemSearchName, mongoose } = await import("@hype/db");
const { titleItemDescription } = await import(
	"@hype/contracts/title-item-info"
);
const { titleItemFix } = await import("./item-info");

const row = (fields: Partial<TitleItemRow>): TitleItemRow => ({
	_id: new mongoose.Types.ObjectId(),
	name: "Title: Test",
	...fields,
});

describe("title item backfill (#1281)", () => {
	test("a title of the day becomes Mythic and gets its description", () => {
		const fix = titleItemFix(
			row({ quality: "Common", titleKey: "leaderboard.daily.gift-giver" }),
			0
		);
		expect(fix?.quality).toBe("Mythic");
		expect(fix?.searchName).toBe(itemSearchName("Mythic", "Title: Test"));
		expect(fix?.description).toBe(
			titleItemDescription("leaderboard.daily.gift-giver")
		);
	});

	test("a staff title becomes Corrupted, even if staff set another quality", () => {
		const fix = titleItemFix(
			row({ description: "Ours.", quality: "Rare", titleKey: "role.admin" }),
			0
		);
		expect(fix).toEqual({
			quality: "Corrupted",
			searchName: itemSearchName("Corrupted", "Title: Test"),
		});
	});

	test("a title without a key goes by its holders only while still Common", () => {
		expect(titleItemFix(row({ quality: "Common" }), 3)?.quality).toBe(
			"Legendary"
		);
		expect(titleItemFix(row({ quality: "Epic" }), 3000)?.quality).toBe(
			undefined
		);
		expect(titleItemFix(row({ price: 500 }), 0)?.description).toContain(
			"buy it in the store"
		);
	});

	test("a title that has both changes nothing (idempotent)", () => {
		const done = row({
			description: "Staff wrote this.",
			quality: "Legendary",
			titleKey: "leaderboard.region.sea",
		});
		expect(titleItemFix(done, 0)).toBeNull();
	});
});
