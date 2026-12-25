/// <reference types="bun" />
// The phone menu is a bottom drawer capped at half the screen. Everything in
// it must stay reachable by scrolling inside it (#784).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (url: URL) => readFileSync(url, "utf8");

const SHEET = read(
	new URL(
		"../../../../../packages/ui/src/components/sidebar-mobile-sheet.tsx",
		import.meta.url
	)
);
const SIDEBAR = read(new URL("./app-sidebar.tsx", import.meta.url));
const MOBILE = SIDEBAR.slice(
	SIDEBAR.indexOf("if (isMobile) {"),
	SIDEBAR.indexOf("</Sidebar>")
);

describe("phone menu drawer (#784)", () => {
	test("the drawer clips and its children wrapper takes the capped height", () => {
		expect(SHEET).toContain("data-[side=bottom]:overflow-hidden");
		expect(SHEET).toContain('className="flex min-h-0 w-full flex-1 flex-col"');
	});

	test("links and footer share one scroll area", () => {
		const scroll = MOBILE.indexOf('data-testid="mobile-nav-scroll"');
		expect(scroll).toBeGreaterThan(-1);
		expect(MOBILE.indexOf("<NavList")).toBeGreaterThan(scroll);
		expect(MOBILE.indexOf("<RailFooter")).toBeGreaterThan(scroll);
		expect(MOBILE).toContain("min-h-0 flex-1 overflow-y-auto");
	});

	test("the logo row has a close button and no top safe-area pad", () => {
		expect(MOBILE).toContain('aria-label={t("Close menu")}');
		expect(MOBILE).not.toContain("safe-area-inset-top");
	});
});
