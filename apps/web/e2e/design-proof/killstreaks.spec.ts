// The merc in 3D shows the killstreak of the weapon in his hands (#2010):
// each sheen on the weapon, each killstreaker in his eyes, at once when
// another is picked, and nothing on a plain weapon or while the game's files
// are missing. He holds still here (reduced motion), so two pictures of him
// can be compared.
import { KILLSTREAK_SHEENS } from "@hype/contracts/player-setting-types";
import { KILLSTREAKERS } from "@hype/contracts/tf2-creations/loadout-item";
import { type Browser, expect, type Page, test } from "@playwright/test";
import sharp from "sharp";

import { BASE_URL } from "../env";
import { DESKTOP, PHONE, shoot as shootPage } from "../new-marks/kit";
import { SLOW } from "../social-proof/kit";
import { enter } from "./kit";

// The test site has neither TF2's item data nor its models: both come from
// the live site, each file once a test.
const LIVE = "https://titan.tf";
const TF2_DATA = /\/(?:assets\/tf|api\/tf2-data\/files)/u;
/** What only a killstreak needs: the sheen's pictures and the eye effects. */
const STREAK_FILES = /\/assets\/tf2\/.*(?:sheen|\/220\d\d\.json)/u;

const DRESSED = { timeout: 120_000 };
/** The sheen the killstreakers are shown with: Mean Green. */
const SHEEN = 4;
/** The sheen picked in the page itself: Hot Rod. */
const PICKED = 7;

const fileName = (name: string) =>
	name.toLowerCase().replaceAll(/[^a-z]+/gu, "-");

interface LiveFile {
	body: Buffer;
	contentType: string | undefined;
	status: number;
}

async function fromLive(path: string): Promise<LiveFile> {
	const live = await fetch(`${LIVE}${path}`);
	return {
		body: Buffer.from(await live.arrayBuffer()),
		contentType: live.headers.get("content-type") ?? undefined,
		status: live.status,
	};
}

/** Serves the game's files. The list it gives grows with each file of a
 * killstreak the page asks for. */
async function routeTf2(page: Page): Promise<string[]> {
	const streakFiles: string[] = [];
	const files = new Map<string, Promise<LiveFile>>();
	await page.route(TF2_DATA, async (route) => {
		const { pathname, search } = new URL(route.request().url());
		const path = `${pathname}${search}`;
		if (STREAK_FILES.test(path)) {
			streakFiles.push(path);
		}
		const file = files.get(path) ?? fromLive(path);
		files.set(path, file);
		await route.fulfill(await file);
	});
	return streakFiles;
}

const stage = (page: Page) => page.locator("[data-poster-stage] canvas");

/** The colours of a picture, red, green and blue in turn. */
type Look = Buffer;

/** Two pictures of the same merc are a step or two of colour apart here and
 * there. A pixel counts as another from this far, over its three colours... */
const OTHER_COLOUR = 20;
/** ...and the merc looks another way from so many of them. On a phone he is
 * small: the two greens are some 50 pixels of the Rocket Launcher apart. */
const OTHER_PIXELS = 20;

/** How many pixels of two pictures are not the same. */
function apart(one: Look, other: Look): number {
	if (one.length !== other.length) {
		return Number.POSITIVE_INFINITY;
	}
	let pixels = 0;
	for (let at = 0; at < one.length; at += 3) {
		let far = 0;
		for (let i = at; i < at + 3; i += 1) {
			far += Math.abs((one[i] ?? 0) - (other[i] ?? 0));
		}
		pixels += far > OTHER_COLOUR ? 1 : 0;
	}
	return pixels;
}

const same = (one: Look, other: Look) => apart(one, other) < OTHER_PIXELS;

/** The merc as he is drawn, once two pictures in a row are the same. */
async function lookOf(page: Page): Promise<Look> {
	await expect(stage(page)).toBeVisible(SLOW);
	await expect(page.getByText("Getting dressed")).toHaveCount(0, DRESSED);
	let look: Look = Buffer.alloc(0);
	await expect
		.poll(async () => {
			const before = look;
			const picture = await stage(page).screenshot();
			look = await sharp(picture).removeAlpha().raw().toBuffer();
			return same(look, before);
		}, DRESSED)
		.toBe(true);
	return look;
}

/** His look once it is none of these: an eye effect loads after him. */
async function newLook(page: Page, known: readonly Look[]): Promise<Look> {
	let look: Look = Buffer.alloc(0);
	await expect
		.poll(async () => {
			look = await lookOf(page);
			return known.some((other) => same(look, other));
		}, DRESSED)
		.toBe(false);
	return look;
}

/** A player's page that holds still. The sidebar stays open: one that opens
 * under the pointer makes the merc smaller, and he looks like another. */
async function enterStill(browser: Browser) {
	const session = await enter(browser, "user2");
	await session.context.addCookies([
		{ name: "titan-rail-open", url: BASE_URL, value: "1" },
	]);
	return session;
}

/** The Soldier with this Rocket Launcher in his hands. */
async function wear(page: Page, weapon: string, team = "red") {
	await page.goto(
		`/loadout/builder?c=soldier&primary=${weapon}&held=primary&team=${team}`
	);
	return lookOf(page);
}

for (const [width, size] of [
	["desktop", DESKTOP],
	["phone", PHONE],
] as const) {
	test(`the merc shows every sheen and killstreaker, ${width} (#2010)`, async ({
		browser,
	}) => {
		test.setTimeout(1_800_000);
		const { context, page } = await enterStill(browser);
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.setViewportSize(size);
		const streakFiles = await routeTf2(page);
		const take = (name: string) =>
			shootPage(page, `2010-${name}`, [size], {
				at: stage(page),
				suite: "design-proof",
			});

		// A plain weapon. The pictures leave the page light, so he is looked at
		// after them.
		await wear(page, "205");
		await take("plain");
		const plain = await lookOf(page);
		// A Killstreak weapon has no sheen: it looks the same.
		expect(apart(await wear(page, "205-t1"), plain)).toBeLessThan(OTHER_PIXELS);
		expect(streakFiles).toEqual([]);

		const looks = [plain];
		for (const [id, name] of KILLSTREAK_SHEENS.entries()) {
			if (id > 0) {
				await wear(page, `205-t2-h${id}`);
				looks.push(await newLook(page, looks));
				await take(`sheen-${fileName(name)}`);
			}
		}
		await wear(page, "205-t2-h1", "blu");
		looks.push(await newLook(page, looks));
		await take("sheen-team-shine-blu");

		// From close by, which the page remembers: no killstreaker, then each.
		const sheenAlone = await wear(page, `205-t3-h${SHEEN}`);
		await page.getByRole("button", { name: "Close-up" }).click();
		const faces = [await newLook(page, [sheenAlone])];
		await take("killstreaker-none");
		for (const { id, name } of KILLSTREAKERS) {
			await wear(page, `205-t3-h${SHEEN}-e${id}`);
			faces.push(await newLook(page, faces));
			await take(`killstreaker-${fileName(name)}`);
		}

		// Another pick shows at once, on the same page.
		await page.getByRole("button", { name: "Close-up" }).click();
		const before = await newLook(page, faces);
		await page.getByLabel("Sheen", { exact: true }).click();
		await page.getByRole("option", { name: KILLSTREAK_SHEENS[PICKED] }).click();
		await newLook(page, [before]);
		await take("picked");
		await context.close();
	});
}

test("without the files a killstreak weapon looks plain (#2010)", async ({
	browser,
}) => {
	test.setTimeout(600_000);
	const { context, page } = await enterStill(browser);
	await page.emulateMedia({ reducedMotion: "reduce" });
	await routeTf2(page);
	await page.route(STREAK_FILES, (route) => route.fulfill({ status: 404 }));
	const plain = await wear(page, "205");
	const eyes = page.waitForResponse(/\/22002\.json/u);
	const bare = await wear(page, "205-t3-h7-e2002");
	expect((await eyes).status()).toBe(404);
	expect(apart(bare, plain)).toBeLessThan(OTHER_PIXELS);
	await context.close();
});
