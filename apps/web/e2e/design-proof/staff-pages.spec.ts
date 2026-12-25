// Every page of the staff console (#1956), and one page of each kind of ticket,
// report, ban vote, creator video, item and mission: as a moderator, an admin
// and root, on a desktop, a tablet and a phone, light and dark. They share one
// left and right edge, have a heading and never scroll sideways, and nobody is
// offered a page that is closed to them. Only looks, and only on the demo site.
import { expect, type Page, test } from "@playwright/test";

import {
	ERROR_BOUNDARY_SELECTOR,
	hasOverflow,
	measureOverflow,
} from "../checks";
import { DESKTOP } from "../new-marks/kit";
import {
	buildManifest,
	loadSeedIds,
	type RouteEntry,
	routeSlug,
} from "../routes";
import { enter } from "./kit";
import {
	expectNoFaults,
	MINUTES,
	SIZES,
	STAFF,
	type StaffRole,
	shoot,
} from "./staff-kit";

const PARAM = /\[[^\]]+\]/g;
/** "[[...country]]": the page also opens without it. */
const OPTIONAL = /\/\[\[[^\]]+\]\]$/;
/** The fixed pages of a role, over the tests that run side by side. */
const PARTS = 3;
/**
 * What stands in for a part that loads: the site's own bars, and Skullet's,
 * which keep the width they had in pixels while they fade out.
 */
const LOADING = "[data-slot=skeleton], [skullet-rect], [skullet-exiting]";
/** A plain list that every staff member has: the others start where it does. */
const USUAL = "/admin/reports";

interface Edge {
	left: number;
	right: number;
}

/** `elsewhere`: it sent us on. `closed`: not for this role. */
type Opened = "closed" | "elsewhere" | "shown";

/** What one test found out about the console as one role. */
class Walk {
	/** Pages this role cannot open. */
	readonly closed: string[] = [];
	readonly faults: string[] = [];
	/** Every address of the console that this role was offered. */
	readonly links = new Set<string>();
	readonly page: Page;
	readonly role: StaffRole;
	private readonly usual = new Map<number, Edge>();

	constructor(page: Page, role: StaffRole) {
		this.page = page;
		this.role = role;
	}

	/** Opens a page and waits until its data is there. */
	async open(path: string): Promise<Opened> {
		const response = await this.page.goto(path);
		if (response?.status() === 404) {
			return "closed";
		}
		expect(response?.status(), path).toBeLessThan(400);
		await expect(this.page.locator("main h1").first(), path).toBeVisible({
			timeout: 30_000,
		});
		// A list that is still loading a slow part is measured all the same.
		await this.page
			.locator(`main :is(${LOADING})`)
			.first()
			.waitFor({ state: "detached", timeout: 5000 })
			.catch(() => undefined);
		return new URL(this.page.url()).pathname === path ? "shown" : "elsewhere";
	}

	/** Remembers the console addresses in `where`. */
	async collect(where = "main"): Promise<void> {
		const found = await this.page
			.locator(`${where} a[href^="/admin"]`)
			.evaluateAll((anchors) =>
				anchors.map((a) => new URL((a as HTMLAnchorElement).href).pathname)
			);
		for (const href of found) {
			this.links.add(href);
		}
	}

	/** Where the page's content starts and ends. */
	private edge(): Promise<Edge | null> {
		return this.page
			.locator("main [data-page]")
			.first()
			.evaluate(
				(el) => {
					const { left, right } = el.getBoundingClientRect();
					return { left: Math.round(left), right: Math.round(right) };
				},
				undefined,
				{ timeout: 2000 }
			)
			.catch(() => null);
	}

	/** The menu, and where a page starts and ends at each width. */
	async start(): Promise<void> {
		// Away from the menu, which opens under the mouse and moves the page.
		await this.page.mouse.move(700, 400);
		await this.open("/admin");
		await this.collect("body");
		await this.open(USUAL);
		for (const size of SIZES) {
			await this.page.setViewportSize(size);
			await this.page.waitForTimeout(250);
			const edge = await this.edge();
			if (!edge) {
				throw new Error(`${USUAL} has no page container`);
			}
			this.usual.set(size.width, edge);
		}
		await this.page.setViewportSize(DESKTOP);
	}

	/** What is wrong with the open page at each width. */
	private async measure(pattern: string): Promise<void> {
		for (const size of SIZES) {
			const at = `${pattern} at ${size.width}`;
			await this.page.setViewportSize(size);
			await this.page.waitForTimeout(250);
			const edge = await this.edge();
			const usual = this.usual.get(size.width);
			if (!edge) {
				this.faults.push(`${at}: no page container`);
			} else if (edge.left !== usual?.left || edge.right !== usual.right) {
				this.faults.push(
					`${at}: ${edge.left} to ${edge.right}, others ${usual?.left} to ${usual?.right}`
				);
			}
			const overflow = await this.page.evaluate(measureOverflow, size.width);
			if (hasOverflow(overflow)) {
				const widest = overflow.offenders[0]?.selector ?? "";
				this.faults.push(`${at}: ${overflow.scrollWidth} px wide (${widest})`);
			}
		}
		await this.page.setViewportSize(DESKTOP);
		if ((await this.page.locator(ERROR_BOUNDARY_SELECTOR).count()) > 0) {
			this.faults.push(`${pattern}: shows an error`);
		}
	}

	/** One broken page must not hide what is wrong with the others. */
	private async attempt(
		pattern: string,
		run: () => Promise<void>
	): Promise<void> {
		await test.step(pattern, async () => {
			try {
				await run();
			} catch (error) {
				this.faults.push(`${pattern}: ${String(error).split("\n")[0]}`);
			}
		});
	}

	/** Root opens everything, and nobody is offered what is closed to them. */
	private shut(pattern: string, path: string): void {
		this.closed.push(pattern);
		if (this.role === "root" || this.links.has(path)) {
			this.faults.push(`${pattern}: offered to ${this.role}, but closed`);
		}
	}

	/** Opens a page, measures it and takes its pictures. */
	visit(pattern: string, path: string): Promise<void> {
		return this.attempt(pattern, async () => {
			const opened = await this.open(path);
			if (opened === "closed") {
				this.shut(pattern, path);
			} else if (opened === "shown") {
				await this.measure(pattern);
				await shoot(this.page, `1956-${this.role}-${routeSlug(pattern)}`);
			}
		});
	}

	/** Opens a page only for the addresses on it. */
	harvest({ path, pattern }: RouteEntry): Promise<void> {
		return this.attempt(pattern, async () => {
			if ((await this.open(path)) === "closed") {
				this.closed.push(path);
			} else {
				await this.collect();
			}
		});
	}

	/** Writes a list in the report and the log. */
	tell(type: string, list: readonly string[]): void {
		const description = list.join(", ") || "none";
		test.info().annotations.push({ description, type });
		console.log(`${this.role}, ${type}: ${description}`);
	}
}

const isRecord = ({ pattern }: RouteEntry) =>
	pattern.replace(OPTIONAL, "").includes("[");

function staffPages() {
	const all = buildManifest(loadSeedIds())
		.filter(({ pattern }) => pattern.startsWith("/admin"))
		.map((page) => ({ ...page, path: page.path.replace(OPTIONAL, "") }));
	return {
		fixed: all.filter((page) => !isRecord(page)),
		records: all.filter(isRecord),
	};
}

for (const role of STAFF) {
	for (let part = 0; part < PARTS; part += 1) {
		test(`${role} pages, part ${part + 1} of ${PARTS}: one width, a heading, no sideways scrolling`, async ({
			browser,
		}) => {
			test.setTimeout(25 * MINUTES);
			const { page } = await enter(browser, role);
			const walk = new Walk(page, role);
			await walk.start();
			// Every third one: heavy pages lie next to each other in the list.
			const mine = staffPages().fixed.filter((_, at) => at % PARTS === part);
			for (const { path, pattern } of mine) {
				await walk.visit(pattern, path);
			}
			walk.tell("closed to this role", walk.closed);
			expectNoFaults(walk.faults);
		});
	}

	test(`${role} pages, single records: one ticket, item, server and so on of each kind`, async ({
		browser,
	}) => {
		test.setTimeout(25 * MINUTES);
		const { page } = await enter(browser, role);
		const walk = new Walk(page, role);
		await walk.start();
		const { fixed, records } = staffPages();
		for (const one of fixed) {
			await walk.harvest(one);
		}
		for (const path of walk.closed) {
			if (walk.links.has(path)) {
				walk.faults.push(`${path}: offered to ${role}, but closed`);
			}
		}

		const known = new Set(fixed.map(({ path }) => path));
		const unseen: string[] = [];
		for (const { path, pattern, unresolved } of records) {
			const shape = new RegExp(`^${pattern.replace(PARAM, "[^/]+")}$`);
			const found = unresolved
				? [...walk.links].find((href) => shape.test(href) && !known.has(href))
				: path;
			if (found) {
				await walk.visit(pattern, found);
			} else {
				unseen.push(pattern);
			}
		}
		walk.tell("not in the demo data, or not linked for this role", unseen);
		walk.tell("closed to this role", walk.closed);
		expectNoFaults(walk.faults);
	});
}
