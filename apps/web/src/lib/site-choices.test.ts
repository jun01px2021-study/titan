/// <reference types="bun" />

// The website choices that moved from one browser to the account (#668): the
// account's choice wins, and one made before the move is sent up once.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
	SITE_CHOICE_KEYS,
	SITE_CHOICE_SETTINGS,
	type SiteChoiceKey,
} from "@hype/contracts/site-choice-settings";

import {
	isSiteChoice,
	type LocalChoices,
	readChoicesAccount,
	rememberChoicesAccount,
	SITE_CHOICES,
	settleChoices,
	writeSiteChoices,
} from "./site-choices";

const DEFAULTS = Object.fromEntries(
	SITE_CHOICE_SETTINGS.map((setting) => [setting.key, setting.default])
) as Record<SiteChoiceKey, boolean>;

const NOTHING_HERE = Object.fromEntries(
	SITE_CHOICE_KEYS.map((key) => [key, null])
) as LocalChoices;

/** An account that chose these, and nothing else. */
const account = (chosen: Partial<Record<SiteChoiceKey, boolean>> = {}) => ({
	saved: Object.keys(chosen),
	values: { ...DEFAULTS, ...chosen },
});

const here = (chosen: Partial<LocalChoices>): LocalChoices => ({
	...NOTHING_HERE,
	...chosen,
});

describe("settling the choices of a browser with the account", () => {
	test("the account's choice wins", () => {
		expect(
			settleChoices({
				account: account({ quietLook: false, siteSnow: true }),
				first: true,
				local: here({ quietLook: true, siteSnow: false }),
				mine: true,
			})
		).toEqual({ send: {}, write: { quietLook: false, siteSnow: true } });
	});

	test("a choice of its own is sent up, off as well as on", () => {
		expect(
			settleChoices({
				account: account({ siteMusic: false }),
				first: true,
				local: here({ navDock: true, siteMusic: false, siteSounds: false }),
				mine: true,
			})
		).toEqual({ send: { navDock: true, siteSounds: false }, write: {} });
	});

	test("once: what is on the account is not sent again", () => {
		expect(
			settleChoices({
				account: account({ navDock: true }),
				first: true,
				local: here({ navDock: true }),
				mine: true,
			})
		).toEqual({ send: {}, write: {} });
	});

	test("a later pass sends nothing, and still follows the account", () => {
		expect(
			settleChoices({
				account: account({ skipChestRoll: true }),
				first: false,
				local: here({ navDock: true }),
				mine: true,
			})
		).toEqual({ send: {}, write: { skipChestRoll: true } });
	});

	test("nobody chose anything: nothing to do", () => {
		expect(
			settleChoices({
				account: account(),
				first: true,
				local: NOTHING_HERE,
				mine: true,
			})
		).toEqual({ send: {}, write: {} });
	});

	test("another account's choices go, and are never sent up", () => {
		expect(
			settleChoices({
				account: account({ siteSnow: true }),
				first: true,
				local: here({ othersFlair: false, siteSnow: false }),
				mine: false,
			})
		).toEqual({ send: {}, write: { othersFlair: null, siteSnow: true } });
	});

	test("a server that does not know a setting yet leaves it alone", () => {
		expect(
			settleChoices({
				account: { saved: [], values: {} },
				first: true,
				local: here({ quietLook: true }),
				mine: false,
			})
		).toEqual({ send: {}, write: {} });
	});
});

describe("where a browser keeps them", () => {
	const g = globalThis as { localStorage?: unknown; window?: unknown };
	let before: { storage: unknown; window: unknown };
	let kept: Map<string, string>;

	beforeEach(() => {
		before = { storage: g.localStorage, window: g.window };
		kept = new Map();
		g.localStorage = {
			getItem: (key: string) => kept.get(key) ?? null,
			removeItem: (key: string) => kept.delete(key),
			setItem: (key: string, value: string) => kept.set(key, value),
		};
		g.window = { localStorage: g.localStorage };
	});
	afterEach(() => {
		g.localStorage = before.storage;
		if (before.window === undefined) {
			Reflect.deleteProperty(g, "window");
		} else {
			g.window = before.window;
		}
	});

	test("every setting of the list has a place, and no other has", () => {
		expect(Object.keys(SITE_CHOICES).sort()).toEqual(
			[...SITE_CHOICE_KEYS].sort()
		);
		expect(isSiteChoice("siteSnow")).toBe(true);
		expect(isSiteChoice("accent")).toBe(false);
	});

	test("on, off and never chosen are three things", () => {
		for (const key of [
			"siteMusic",
			"siteSnow",
			"siteSounds",
			"skipChestRoll",
		] as const) {
			const store = SITE_CHOICES[key];
			expect(store.read()).toBeNull();
			for (const value of [true, false, null]) {
				store.write(value);
				expect(store.read()).toBe(value);
			}
		}
		expect(kept.size).toBe(0);
	});

	test("only the choices named are written", () => {
		writeSiteChoices({ siteSnow: false, skipChestRoll: true });
		expect(Object.fromEntries(kept)).toEqual({
			"titan-snow": "off",
			"titan.chests.skip-roll": "1",
		});
		writeSiteChoices({ siteSnow: null });
		expect(Object.fromEntries(kept)).toEqual({ "titan.chests.skip-roll": "1" });
	});

	test("choices from before the move are read as they were", () => {
		kept.set("titan-snow", "off");
		kept.set("titan-music", "on");
		kept.set("hype:sfx", "off");
		kept.set("titan.chests.skip-roll", "1");
		expect(SITE_CHOICES.siteSnow.read()).toBe(false);
		expect(SITE_CHOICES.siteMusic.read()).toBe(true);
		expect(SITE_CHOICES.siteSounds.read()).toBe(false);
		expect(SITE_CHOICES.skipChestRoll.read()).toBe(true);
	});

	test("the account they were settled with is remembered", () => {
		expect(readChoicesAccount()).toBeNull();
		rememberChoicesAccount("7");
		expect(readChoicesAccount()).toBe("7");
	});
});
