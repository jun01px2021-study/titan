/// <reference types="bun" />

/**
 * A player in a staff list opens their profile card like everywhere else on
 * the site (#1071): every Person is given the player's SteamID. If this
 * fails: pass `steamId` to the new Person. A new entry in the list below
 * needs a reason like the others.
 */

import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(import.meta.dir, "../../../../../..");
const SOURCE = "apps/web/src";
const TEST_FILE = /\.test\.tsx$/;
/** One `<Person … />`, up to the end of its tag. */
const PERSON = /<Person\s[\s\S]*?\/>/g;
const STEAM_ID = /\bsteamId=/;

const NO_CARD_ALLOWED: Record<string, string> = {
	"apps/web/src/components/admin/bug-reports/bug-report-list.tsx":
		"a row that is itself a link to the bug report, whose page has the card",
	"apps/web/src/components/admin/email/members-panel.tsx":
		"a staff mailbox: the member list carries no SteamID",
	"apps/web/src/components/admin/news/post-row.tsx":
		"the author of a post carries no SteamID",
	"apps/web/src/components/admin/news/update-row.tsx":
		"the author of an update carries no SteamID",
	"apps/web/src/components/admin/pickers/player-search.tsx":
		"a search result inside the picker's button: no link in a button",
	"apps/web/src/components/admin/reports/report-list.tsx":
		"a row that is itself a link to the report, whose page has the card",
	"apps/web/src/components/admin/requests/request-list.tsx":
		"a row that is itself a link to the request, whose page has the card",
	"apps/web/src/components/admin/sponsorships/sponsorship-list.tsx":
		"a row that is itself a link to the sponsorship, whose page has the card",
	"apps/web/src/components/commerce/admin-economy-panels.tsx":
		"a row that is itself a link to the player's ledger",
	"apps/web/src/components/commerce/admin-ledger.tsx":
		"a row that is itself a link to the player's ledger",
};

const withoutCard = readdirSync(join(ROOT, SOURCE), {
	encoding: "utf8",
	recursive: true,
})
	.filter((name) => name.endsWith(".tsx") && !TEST_FILE.test(name))
	.map((name) => join(ROOT, SOURCE, name))
	.filter((path) =>
		(readFileSync(path, "utf8").match(PERSON) ?? []).some(
			(tag) => !STEAM_ID.test(tag)
		)
	)
	.map((path) => relative(ROOT, path).replaceAll("\\", "/"))
	.sort();

describe("staff lists", () => {
	test("the pattern sees a Person without a SteamID", () => {
		const tag = '<Person\n\tavatar={a}\n\tid={id}\n\tname="Ann"\n/>';
		expect(tag.match(PERSON)).toEqual([tag]);
		expect(STEAM_ID.test(tag)).toBe(false);
		expect(STEAM_ID.test('<Person id={id} name="Ann" steamId={s} />')).toBe(
			true
		);
	});

	test("open the player's profile card", () => {
		// Equal, not a subset: an entry that is not needed any more goes away.
		expect(withoutCard).toEqual(Object.keys(NO_CARD_ALLOWED).sort());
	});
});
