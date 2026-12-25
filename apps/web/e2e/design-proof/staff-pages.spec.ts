// Every page of the staff console (#1956), and one page of each kind of ticket,
// report, ban vote, creator video, item and mission: opened as root on a
// desktop, a tablet and a phone. They share one left and right edge, have a
// heading and never scroll sideways. Only looks, and only on the demo site.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";

import {
	ERROR_BOUNDARY_SELECTOR,
	hasOverflow,
	measureOverflow,
} from "../checks";
import { SCREENSHOT_DIR } from "../env";
import { DESKTOP, PHONE } from "../new-marks/kit";
import { buildManifest, loadSeedIds, routeSlug } from "../routes";
import { enter } from "./kit";

const SIZES = [DESKTOP, { height: 1180, width: 820 }, PHONE];
const SHOTS = join(SCREENSHOT_DIR, "design-proof");
const PARAM = /\[[^\]]+\]/g;
const MINUTES = 60_000;

interface Edges {
	left: number;
	pattern: string;
	right: number;
	width: number;
}

const staffPages = () =>
	buildManifest(loadSeedIds()).filter(({ pattern }) =>
		pattern.startsWith("/admin")
	);

/** Opens a page and waits until its data is there; false when it sent us on. */
async function open(page: Page, path: string): Promise<boolean> {
	const response = await page.goto(path);
	expect(response?.status(), path).toBeLessThan(400);
	await expect(page.locator("main h1").first(), path).toBeVisible({
		timeout: 30_000,
	});
	// A list that is still loading a slow part is measured all the same.
	await page
		.locator("main [data-slot=skeleton]")
		.first()
		.waitFor({ state: "detached", timeout: 5000 })
		.catch(() => undefined);
	return new URL(page.url()).pathname === path;
}

/** Where the page's content starts and ends, and what is wrong with it. */
async function look(page: Page, pattern: string, faults: string[]) {
	const edges: Edges[] = [];
	for (const size of SIZES) {
		await page.setViewportSize(size);
		await page.waitForTimeout(250);
		const box = await page
			.locator("main [data-page]")
			.first()
			.evaluate((el) => {
				const { left, right } = el.getBoundingClientRect();
				return { left: Math.round(left), right: Math.round(right) };
			})
			.catch(() => null);
		if (box) {
			edges.push({ ...box, pattern, width: size.width });
		} else {
			faults.push(`${pattern} at ${size.width}: no page container`);
		}
		const overflow = await page.evaluate(measureOverflow, size.width);
		if (hasOverflow(overflow)) {
			const widest = overflow.offenders[0]?.selector ?? "";
			faults.push(
				`${pattern} at ${size.width}: ${overflow.scrollWidth} px wide (${widest})`
			);
		}
		await page.screenshot({
			animations: "disabled",
			path: join(SHOTS, `1956-${routeSlug(pattern)}-${size.width}.png`),
		});
	}
	if ((await page.locator(ERROR_BOUNDARY_SELECTOR).count()) > 0) {
		faults.push(`${pattern}: shows an error`);
	}
	await page.setViewportSize(DESKTOP);
	return edges;
}

/** Pages whose content does not start and end where most pages do. */
function offEdge(edges: readonly Edges[]): string[] {
	return SIZES.flatMap(({ width }) => {
		const here = edges.filter((one) => one.width === width);
		const counts = new Map<string, number>();
		for (const { left, right } of here) {
			const key = `${left} to ${right}`;
			counts.set(key, (counts.get(key) ?? 0) + 1);
		}
		const [usual] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [""];
		return here
			.filter(({ left, right }) => `${left} to ${right}` !== usual)
			.map(
				({ left, pattern, right }) =>
					`${pattern} at ${width}: ${left} to ${right}, others ${usual}`
			);
	});
}

test("staff pages: one width, a heading and no sideways scrolling", async ({
	browser,
}) => {
	test.setTimeout(35 * MINUTES);
	mkdirSync(SHOTS, { recursive: true });
	const { page } = await enter(browser, "root");
	// Away from the menu, which opens under the mouse and moves the page.
	await page.mouse.move(700, 400);
	const all = staffPages();
	const faults: string[] = [];
	const edges: Edges[] = [];
	/** Addresses of single tickets, items and so on, found on the way. */
	const links = new Set<string>();

	const visit = async (pattern: string, path: string) => {
		try {
			if (await open(page, path)) {
				edges.push(...(await look(page, pattern, faults)));
			}
		} catch (error) {
			// One broken page must not hide what is wrong with the others.
			faults.push(`${pattern}: ${String(error).split("\n")[0]}`);
			return;
		}
		const found = await page
			.locator('main a[href^="/admin/"]')
			.evaluateAll((anchors) =>
				anchors.map((a) => new URL((a as HTMLAnchorElement).href).pathname)
			);
		for (const href of found) {
			links.add(href);
		}
	};

	const fixed = all.filter(({ pattern }) => !pattern.includes("["));
	for (const { path, pattern } of fixed) {
		await test.step(pattern, () => visit(pattern, path));
	}

	const known = new Set(fixed.map(({ path }) => path));
	const unseen: string[] = [];
	for (const one of all.filter(({ pattern }) => pattern.includes("["))) {
		const shape = new RegExp(`^${one.pattern.replace(PARAM, "[^/]+")}$`);
		const path = one.unresolved
			? [...links].find((href) => shape.test(href) && !known.has(href))
			: one.path;
		if (path) {
			await test.step(one.pattern, () => visit(one.pattern, path));
		} else {
			unseen.push(one.pattern);
		}
	}
	test.info().annotations.push({
		description: unseen.join(", "),
		type: "not in the demo data",
	});
	console.log(`Not in the demo data: ${unseen.join(", ")}`);
	expect([...faults, ...offEdge(edges)]).toEqual([]);
});
