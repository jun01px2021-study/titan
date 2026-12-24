// The website pages the game opens by chat command or from its "Website pages"
// menu (titan-players/pages.sp, titantf/titan#1852). `bun run game:test`.
// apps/web/e2e/in-game opens every one of them signed in.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { PROFILE_PAGES } from "../../apps/web/src/config/profile-pages";
import { LEGACY_REDIRECTS } from "../../apps/web/src/lib/legacy-redirects";
import { toPosix } from "../lib/posix-path";
import { ROOT, SCRIPTING } from "./plugin-deps";

/** Visible characters of a menu line (TITAN_MENU_WIDTH) and SourceMod's title. */
const MENU_WIDTH = 32;
const ROW =
	/\{ "(?<commands>[a-z_ ]*)", "(?<path>[^"]*)", "(?<title>[^"]*)", "(?<help>[^"]*)", PageGroup_\w+, (?<from>\d+), (?<to>\d+) \}/gu;
const GROUP_RE = /\/?\([^/]+\)/gu;

const source = readFileSync(join(SCRIPTING, "titan-players/pages.sp"), "utf8");
const table = source.slice(
	source.indexOf("g_SitePages[] ="),
	source.indexOf("\n};")
);
const rows = [...table.matchAll(ROW)].map((m) => m.groups ?? {});

/** Addresses with a page of their own, without a `[param]`. */
const pages = new Set(
	readdirSync(join(ROOT, "apps/web/src/app"), {
		encoding: "utf8",
		recursive: true,
	})
		.map(toPosix)
		.filter((file) => file.endsWith("/page.tsx") && !file.includes("["))
		.map((file) => `/${file.slice(0, -"/page.tsx".length)}`)
		.map((path) => path.replace(GROUP_RE, "") || "/")
);
// "<you>" is the player's own SteamID64; Activity is the profile itself.
for (const { id } of PROFILE_PAGES.filter((tab) => tab.id !== "activity")) {
	pages.add(`/u/<you>/${id}`);
}

describe("website pages opened from the game (#1852)", () => {
	test("every row of the table is read", () => {
		expect(rows.length).toBeGreaterThan(30);
		expect(rows.length).toBe(table.split("PageGroup_").length - 1);
	});

	test("every address is a page of the site, not a redirect", () => {
		const moved = new Set(LEGACY_REDIRECTS.map(([from]) => from));
		const wrong = rows
			.map((row) => row.path?.split("?")[0] ?? "")
			.filter((path) => !pages.has(path) || moved.has(path));
		expect(wrong).toEqual([]);
	});

	test("one row per page, and its name fits on a menu line", () => {
		const paths = rows.map((row) => row.path);
		expect(new Set(paths).size).toBe(paths.length);
		for (const row of rows) {
			expect(row.title?.length).toBeGreaterThan(0);
			expect(row.title?.length).toBeLessThanOrEqual(MENU_WIDTH - 1);
		}
	});

	test("a command says what it does, and fits its field", () => {
		for (const row of rows.filter(({ commands }) => commands)) {
			expect(row.help).not.toBe("");
			expect(row.help?.length).toBeLessThan(80);
			expect(row.commands?.length).toBeLessThan(80);
			expect(row.commands?.split(" ").length).toBeLessThanOrEqual(8);
		}
	});
});
