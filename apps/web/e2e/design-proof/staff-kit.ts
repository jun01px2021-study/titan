// What the staff walks share (#1956, #2002). `E2E_STAFF=1` runs them, and
// .github/workflows/e2e-one.yml (suite `staff`) gives each role's pages and
// review pages a machine of its own: a test's title starts with the role and
// "pages" or "reviews", which is what a machine picks its tests by.
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import {
	type Browser,
	expect,
	type Locator,
	type Page,
} from "@playwright/test";

import { AUTH_DIR, ROLE_USERS, SEED_IDS_FILE } from "../env";
import type { Session } from "../flows/helpers";
import { DESKTOP, PHONE, shoot as shootPage } from "../new-marks/kit";
import { loadSeedIds } from "../routes";
import { inDatabase, signIn } from "../two-step/kit";
import { enter } from "./kit";

export const STAFF = ["mod", "admin", "root"] as const;
export type StaffRole = (typeof STAFF)[number];
export const SIZES = [PHONE, { height: 1180, width: 820 }, DESKTOP];
export const MINUTES = 60_000;

/** Sending something to the Workshop takes ten gems; they are not spent. */
const GIVE_GEMS = `
	await db.ProfileModel.updateOne({ userId: user._id }, { $max: { gems: 10 } });
`;

export const giveGems = (key: string): string =>
	inDatabase("give gems", GIVE_GEMS, { KEY: key });

export const shoot = (page: Page, name: string, at?: Locator) =>
	shootPage(page, name, SIZES, { at, suite: "staff" });

/**
 * Makes something once for this demo database, whichever test comes first: a
 * failed test gets a new worker, and players may send only so much an hour.
 */
export async function once<T extends object>(
	name: string,
	make: () => Promise<T>
): Promise<T> {
	const file = join(AUTH_DIR, `staff-${name}.json`);
	const made = statSync(file, { throwIfNoEntry: false });
	if (made && made.mtimeMs > statSync(SEED_IDS_FILE).mtimeMs) {
		return JSON.parse(readFileSync(file, "utf8")) as T;
	}
	const result = await make();
	writeFileSync(file, JSON.stringify(result));
	return result;
}

/** Any demo player, by the key of the demo data. */
export async function enterAs(browser: Browser, key: string): Promise<Session> {
	const session = await enter(browser, "user2");
	if (key !== ROLE_USERS.user2) {
		await signIn(session.context, key);
	}
	return session;
}

export const personOf = (key: string): string => {
	const person = loadSeedIds().people.find((one) => one.key === key);
	if (!person) {
		throw new Error(`no demo player ${key}`);
	}
	return person.id;
};

const cards = (page: Page) =>
	page.getByRole("main").first().getByRole("listitem");

/** The card of one item or vote in a staff list, by its whole title. */
export const cardOf = (page: Page, title: string) =>
	cards(page).filter({
		has: page.getByRole("heading", { exact: true, name: title }),
	});

/** The first card with these words on it. */
export const cardWith = (page: Page, words: string) =>
	cards(page).filter({ hasText: words }).first();

export const press = (where: Locator, name: string) =>
	where.getByRole("button", { exact: true, name });

/**
 * Scrolls to the card until `part` of it shows. A card loads once it is on
 * screen, and the ones above it can push it off again while they load.
 */
export const bring = (card: Locator, part: Locator) =>
	expect(async () => {
		await card.scrollIntoViewIfNeeded({ timeout: 5000 });
		await expect(part).toBeVisible({ timeout: 5000 });
	}).toPass({ timeout: 45_000 });

/** The card that scrolls the page must not hold a second scroll bar. */
const scrollsAlone = (button: Element): boolean => {
	for (let el = button.parentElement; el; el = el.parentElement) {
		if (el.tagName === "MAIN") {
			return false;
		}
		const { overflowY } = getComputedStyle(el);
		const scrolls = overflowY === "auto" || overflowY === "scroll";
		if (scrolls && el.scrollHeight > el.clientHeight + 1) {
			return true;
		}
	}
	return false;
};

/**
 * What is wrong with how a case fits: something off the side of the screen, or
 * its buttons in a box with a scroll bar of its own. At every size.
 */
export async function misfits(
	page: Page,
	name: string,
	button?: Locator
): Promise<string[]> {
	const faults: string[] = [];
	for (const size of SIZES) {
		await page.setViewportSize(size);
		await page.waitForTimeout(250);
		const extra = await page.evaluate(
			() =>
				document.documentElement.scrollWidth -
				document.documentElement.clientWidth
		);
		if (extra > 0) {
			faults.push(`${name} at ${size.width}: ${extra} px too wide`);
		}
		if (!button) {
			continue;
		}
		if (await button.evaluate(scrollsAlone)) {
			faults.push(`${name} at ${size.width}: its buttons scroll apart`);
		}
		const box = await button.boundingBox();
		if (!box || box.x < 0 || box.x + box.width > size.width) {
			faults.push(`${name} at ${size.width}: a button is off the screen`);
		}
	}
	await page.setViewportSize(DESKTOP);
	return faults;
}

export const expectNoFaults = (faults: readonly string[]) =>
	expect(faults, faults.join("\n")).toEqual([]);
