/// <reference types="bun" />
// A theme the player designed is worn as data, without a picture file. Its slot
// must be as full as the one of a shop theme (#2009): a picture of the design,
// a palette, "Custom theme" and the name.
import { describe, expect, test } from "bun:test";
import type { FlairMine } from "@hype/contracts/flair";
import type { FlairLoadout } from "@hype/contracts/flair-catalog";
import { OWN_SITE_THEME_ITEM } from "@hype/contracts/site-themes";
import type { ThemeDesigns } from "@hype/contracts/theme-designs";
import { OWN_THEME_ID, type ThemeLook } from "@hype/contracts/theme-look";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { ME_QUERY_KEY } from "@/lib/live/query-keys";
import { renderWithSwitches } from "@/lib/testing/render-with-switches";
import type { Me } from "@/lib/types";

import { DesignLink } from "./design-link";
import { opensInDesigner } from "./design-slot";
import { DesignTiles, listedDesigns } from "./design-tiles";
import { DESIGNS_KEY } from "./flair-key";
import { ProfileLookView } from "./profile-look";
import { FLAIR_QUERY_KEY, withOwnTheme } from "./use-my-flair";

const SELF = { avatar: "", name: "Sample", steamId: "76561198000000001" };
const LOOK: ThemeLook = {
	day: {
		button: "#1d6a4a",
		card: "#e4f1ea",
		page: "#f4faf7",
		text: "#10241b",
	},
	motion: "none",
	night: {
		button: "#7cc7ff",
		card: "#1d2530",
		page: "#10161e",
		text: "#ecf2f8",
	},
	pieces: {},
	scene: { id: "autumn", kind: "drawn" },
};
const SUNSET = { id: "d1", look: LOOK };
const FOREST = { id: "d2", look: LOOK };
const WORN: FlairLoadout = { own: SUNSET, theme: OWN_THEME_ID };
const noop = () => undefined;

/** `node` for a Titan+ member with these saved designs. */
function render(node: ReactNode, saved: { id: string; name: string }[] = []) {
	const client = new QueryClient();
	client.setQueryData(ME_QUERY_KEY, {
		plus: true,
		user: { id: "u1", steamId: SELF.steamId },
	} as unknown as Me);
	client.setQueryData(FLAIR_QUERY_KEY, {
		equipped: {},
		owned: [],
	} as unknown as FlairMine);
	client.setQueryData(DESIGNS_KEY, {
		designs: saved.map((design) => ({ ...design, look: LOOK })),
		plus: true,
	} as unknown as ThemeDesigns);
	return renderWithSwitches(
		<QueryClientProvider client={client}>{node}</QueryClientProvider>,
		null
	);
}

const loadout = (
	equipped: FlairLoadout,
	saved?: { id: string; name: string }[]
) =>
	render(
		<ProfileLookView
			equipped={equipped}
			onEquip={noop}
			owned={new Set<string>()}
			self={SELF}
		/>,
		saved
	);

/** The markup of the button with exactly this label; "" when there is none. */
const button = (html: string, label: string): string =>
	html
		.split("<button")
		.find((part) => part.includes(`aria-label="${label}"`))
		?.split("</button>")[0] ?? "";

describe("the profile theme slot", () => {
	test("shows the player's own theme as a full tile with its name", () => {
		const slot = button(
			loadout(WORN, [{ id: "d1", name: "Sunset" }]),
			"Profile theme: Custom theme, Sunset"
		);
		expect(slot).toContain("item-frame");
		expect(slot).not.toContain("border-dashed");
		// The picture has a width of its own: as a bare flex child it had none.
		expect(slot).toContain("h-12 w-full");
		expect(slot).toContain("theme-thumb--own");
		expect(slot).toContain("--day-page:");
		expect(slot).toContain("--night-page:");
		expect(slot).toContain("lucide-palette");
		expect(slot).not.toContain("lucide-plus");
	});

	test("is full before the name is known", () => {
		expect(button(loadout(WORN), "Profile theme: Custom theme")).toContain(
			"theme-thumb--own"
		);
	});

	test("shows a shop theme by its picture and name", () => {
		const slot = button(
			loadout({ theme: "theme-badlands" }),
			"Profile theme: Final Delivery"
		);
		expect(slot).toContain("item-frame");
		expect(slot).toContain("theme-thumb--badlands");
	});

	test("has the plus sign without a theme", () => {
		const slot = button(loadout({}), "Profile theme (empty)");
		expect(slot).toContain("lucide-plus");
		expect(slot).toContain("border-dashed");
	});

	test("has the same tile for the whole website", () => {
		const slot = button(
			loadout({ siteOwn: SUNSET, siteTheme: OWN_SITE_THEME_ITEM }),
			"Site theme: Custom theme"
		);
		expect(slot).toContain("item-frame");
		expect(slot).toContain("theme-thumb--own");
	});
});

describe("the choices behind the slot", () => {
	const tiles = (saved: { id: string; name: string }[]) =>
		render(
			<DesignTiles kind="theme" onDone={noop} onTry={noop} worn={SUNSET} />,
			saved
		);

	test("list every design and mark the worn one", () => {
		const html = tiles([
			{ id: "d1", name: "Sunset" },
			{ id: "d2", name: "Forest" },
		]);
		expect(button(html, "Sunset")).toContain('aria-pressed="true"');
		expect(button(html, "Forest")).toContain('aria-pressed="false"');
		expect(button(html, "Forest")).toContain("theme-thumb--own");
	});

	test("have the worn design when the list does not", () => {
		expect(listedDesigns([{ ...FOREST, name: "Forest" }], SUNSET)).toEqual([
			{ ...SUNSET, name: "Custom theme" },
			{ ...FOREST, name: "Forest" },
		]);
		expect(listedDesigns([], undefined)).toEqual([]);
		expect(button(tiles([]), "Custom theme")).toContain('aria-pressed="true"');
	});

	test("lead to the designer, to edit when it opens the worn design", () => {
		expect(opensInDesigner(WORN, "theme")).toBe(true);
		expect(opensInDesigner({}, "theme")).toBe(false);
		// The designer takes the design on the profile before the website's.
		const both = { ...WORN, siteOwn: FOREST, siteTheme: OWN_SITE_THEME_ITEM };
		expect(opensInDesigner(both, "siteTheme")).toBe(false);
		expect(render(<DesignLink editing kind="theme" />)).toContain(
			"Edit in the theme designer"
		);
		expect(render(<DesignLink kind="theme" />)).toContain("Design your own");
	});

	test("put a design on in place of the theme and what was worn over it", () => {
		const before: FlairLoadout = {
			hat: "hat-party",
			theme: "theme-badlands",
			themeOver: ["hat"],
		};
		expect(withOwnTheme(before, SUNSET)).toEqual({
			hat: "hat-party",
			own: SUNSET,
			theme: OWN_THEME_ID,
			themeOver: undefined,
		});
	});
});
