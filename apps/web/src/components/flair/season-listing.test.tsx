/// <reference types="bun" />
// Every web surface that lists flair, by the one listing rule
// (@hype/contracts/flair-listing): outside its season an unowned season item
// is not listed and no festive word shows; while the season runs it is listed
// and says it is the campaign contract's reward, with no counter of its own
// (#1628); an owned one is always listed. Surfaces: the Loadout's item picker
// (FlairChoices) and the Flair settings view.
import { afterEach, describe, expect, setSystemTime, test } from "bun:test";
import { CHRISTMAS_2026, findFlairItem } from "@hype/contracts/flair-catalog";

import { renderWithSwitches } from "@/lib/testing/render-with-switches";

import { lockedReason } from "./flair-preview";
import { FlairSettingsView } from "./flair-settings";
import { FlairChoices } from "./look-picker";

const SANTA = "hat-santa-2026";
const SANTA_NAME = "Santa Hat 2026";
const FESTIVE = /festive|santa hat/i;
const COUNTER = /\d+ of \d+/;
const OWNER = "76561198000000001";
const SOME_OWNED = new Set(["hat-party"]);
const CLOSED = [CHRISTMAS_2026.from - 1, CHRISTMAS_2026.until];
const DURING = Date.UTC(2026, 11, 20, 12);
const noop = () => undefined;

const picker = (now: number, owned: ReadonlySet<string> = SOME_OWNED) => {
	setSystemTime(now);
	return renderWithSwitches(
		<FlairChoices
			equipped={{}}
			kind="hat"
			onLocked={noop}
			onPick={noop}
			onTry={noop}
			owned={owned}
			owner={OWNER}
			pending={false}
		/>,
		null
	);
};

const settings = (now: number, owned: ReadonlySet<string> = SOME_OWNED) => {
	setSystemTime(now);
	return renderWithSwitches(
		<FlairSettingsView
			equipped={{}}
			onEquip={noop}
			onShowOthers={noop}
			owned={owned}
			self={{ avatar: "", name: "Kettle Drum", steamId: OWNER }}
			showOthers
		/>,
		null
	);
};

afterEach(() => {
	setSystemTime();
});

describe("the Loadout's item picker", () => {
	test("outside the season: no unowned season item, the rest listed", () => {
		for (const now of CLOSED) {
			const html = picker(now);
			expect(html).not.toMatch(FESTIVE);
			expect(html).toContain("Party hat");
			expect(html).toContain("Little crown");
		}
	});

	test("while the season runs: listed as its reward, with no counter", () => {
		const html = picker(DURING);
		expect(html).toContain(SANTA_NAME);
		expect(html).toContain("Season reward");
		expect(html).not.toMatch(COUNTER);
	});

	test("owned: listed and wearable at any date", () => {
		for (const now of [...CLOSED, DURING]) {
			const html = picker(now, new Set([SANTA]));
			expect(html).toContain(`aria-label="${SANTA_NAME}"`);
		}
	});

	test("the locked tile's sentence points at the campaign contract", () => {
		const santa = findFlairItem(SANTA);
		expect(santa).toBeDefined();
		if (santa) {
			expect(lockedReason(santa)).toBe(
				"Santa Hat 2026: The Christmas 2026 season reward: finish the season's campaign contract while it runs and it is yours to keep."
			);
		}
	});
});

describe("the Flair settings view", () => {
	test("outside the season: no unowned season item", () => {
		for (const now of CLOSED) {
			const html = settings(now);
			expect(html).not.toMatch(FESTIVE);
			expect(html).toContain("Little crown");
		}
	});

	test("while the season runs: listed with how to get it", () => {
		const html = settings(DURING);
		expect(html).toContain(`${SANTA_NAME}, locked.`);
		expect(html).toContain("campaign contract");
		expect(html).not.toMatch(COUNTER);
	});

	test("owned: listed at any date", () => {
		for (const now of [...CLOSED, DURING]) {
			const html = settings(now, new Set([SANTA]));
			expect(html).toContain(SANTA_NAME);
			expect(html).not.toContain(`${SANTA_NAME}, locked.`);
		}
	});
});
