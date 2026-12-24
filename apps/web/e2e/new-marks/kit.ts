// What the marks walk shares (#1869): the player's news, a mark by the words a
// screen reader hears, and one picture per theme and width.
import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { expect, type Locator, type Page } from "@playwright/test";

import { SCREENSHOT_DIR } from "../env";
import type { Api } from "../flows/helpers";

export const DESKTOP = { height: 900, width: 1440 };
export const PHONE = { height: 844, width: 390 };

interface Section {
	claim: boolean;
	count: number;
	id: string;
	todo?: { id: string; kind: string }[];
}

/** What the account has, by section. */
export async function newsOf(api: Api): Promise<Map<string, Section>> {
	const { body, status } = await api.get<{ sections: Section[] }>(
		"/api/me/news"
	);
	expect(status).toBe(200);
	return new Map(body.sections.map((section) => [section.id, section]));
}

/** Waits until the account has nothing new in these sections any more. */
export const expectSeen = (api: Api, ...ids: string[]) =>
	expect
		.poll(
			async () => {
				const news = await newsOf(api);
				return ids.filter((id) => (news.get(id)?.count ?? 0) > 0);
			},
			{ timeout: 30_000 }
		)
		.toEqual([]);

/** The kinds of things that wait in a section. */
export const waiting = async (api: Api, id: string): Promise<string[]> =>
	((await newsOf(api)).get(id)?.todo ?? []).map(({ kind }) => kind);

/** A mark says why in words only a screen reader gets: it is never "visible". */
export const expectMark = (where: Locator, why: RegExp | string) =>
	expect(where.getByText(why).first()).toBeAttached({ timeout: 30_000 });

export const expectNoMark = (where: Locator, why: RegExp | string) =>
	expect(where.getByText(why)).toHaveCount(0, { timeout: 30_000 });

/** As another tab would tell it, so the page keeps its state. */
async function setTheme(page: Page, theme: "dark" | "light") {
	await expect(async () => {
		await page.evaluate((value) => {
			window.localStorage.setItem("theme", value);
			window.dispatchEvent(
				new StorageEvent("storage", { key: "theme", newValue: value })
			);
		}, theme);
		await expect(page.locator("html")).toHaveClass(new RegExp(theme), {
			timeout: 1000,
		});
	}).toPass({ timeout: 15_000 });
}

/** The page as it is now, light and dark, on a desktop and on a phone. */
export async function shoot(
	page: Page,
	name: string,
	sizes: readonly { height: number; width: number }[] = [PHONE, DESKTOP],
	/** `at`: what has to be in the middle of the picture. */
	{ at, suite = "new-marks" }: { at?: Locator; suite?: string } = {}
) {
	const shots = join(SCREENSHOT_DIR, suite);
	mkdirSync(shots, { recursive: true });
	const before = page.viewportSize() ?? DESKTOP;
	for (const theme of ["dark", "light"] as const) {
		await setTheme(page, theme);
		for (const size of sizes) {
			await page.setViewportSize(size);
			await at?.evaluate((el) => el.scrollIntoView({ block: "center" }));
			await page.waitForTimeout(400);
			await page.screenshot({
				animations: "disabled",
				path: join(shots, `${name}-${theme}-${size.width}.png`),
			});
		}
	}
	await page.setViewportSize(before);
}
