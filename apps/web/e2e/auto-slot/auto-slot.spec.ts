// Auto slot of the collection book (#1772): a demo player with spare copies
// slots them all at once, on a desktop and on a phone, with a picture of each
// step, then takes them out again (#1821). It gives and moves copies, so it
// runs alone and is no part of a full run. The e2e servers run no jobs: the walk works the saved job off itself.
import { mkdirSync } from "node:fs";
import { join } from "node:path";

import type { BulkJobStart, BulkJobView } from "@hype/contracts/bulk-jobs";
import type {
	AutoSlotCopy,
	AutoSlotPreview,
	CollectionJobRequest,
} from "@hype/contracts/collection-auto-slot";
import { expect, type Locator, type Page, test } from "@playwright/test";

import { BASE_URL, ROLE_USERS, SCREENSHOT_DIR } from "../env";
import { forceTheme } from "../fixtures";
import { type Api, clearRewards, me, openSession } from "../flows/helpers";
import { loadSeedIds } from "../routes";
import { inDatabase } from "../two-step/kit";

const SHOTS = join(SCREENSHOT_DIR, "auto-slot");
/** One player per size: a book takes an item only once. */
const WALKS = [
	{ name: "desktop", role: "user", size: { height: 900, width: 1440 } },
	{ name: "phone", role: "user2", size: { height: 844, width: 390 } },
] as const;

const PREVIEW = "/api/inventory/collection/auto-slot/preview";
const JOBS = "/api/inventory/collection/auto-slot/jobs";
const BOOK_TOTAL = /^[\d,]+ \/ [\d,]+ items$/;
const TOO_FEW = /^Left alone: .*with too few copies/;
/** Demo items with a place in the book; the walk takes ones that are new. */
const NAMES = [
	"Kirby Trail",
	"Medic!",
	"Devil Smiley Trail",
	"Battle Cry",
	"Taunt Confetti",
	"Death Rattle",
	"Meat Chunk",
	"Battlefield Trail",
	"Sandvich",
	"Dispenser Jukebox",
	"Name Paint",
	"Chat Paint",
	"Bottle o' Bonk",
	"Respawn Halo",
	"Okami Trail",
	"Kaleidoscope Trail",
];
/** Levels of the three copies of each spare item: the lowest is not first. */
const LEVELS = [40, 5, 20];
const TILE = `Level ${Math.min(...LEVELS)}, 1 of ${LEVELS.length}`;
const TILE_ON = new RegExp(`${TILE}, will be slotted$`);
const TILE_OFF = new RegExp(`${TILE}, stays with you$`);

/** Three copies of four items KEY never had, and one copy of a fifth. */
const STOCK = `
	const { grantItems } = await import("./src/services/inventory/items");
	const names = JSON.parse(process.env.NAMES);
	const levels = JSON.parse(process.env.LEVELS);
	const userId = user._id;
	const known = new Set();
	for (const model of [
		db.InventoryItemModel,
		db.CollectionSlotModel,
		db.LoadoutSlotModel,
	]) {
		for (const id of await model.distinct("itemId", { userId })) {
			known.add(String(id));
		}
	}
	const defs = await db.StoreItemModel.find({
		name: { $in: names },
		price: { $gt: 0 },
		retiredAt: null,
	}).lean();
	const picked = names
		.flatMap((name) => defs.filter((def) => def.name === name))
		.filter((def) => !known.has(String(def._id)))
		.slice(0, 5)
		.map((def) => String(def._id));
	if (picked.length < 5) {
		throw new Error("too few demo items this player never had");
	}
	const owner = { steamId: user.steamId, userId: String(userId) };
	const give = (itemId, n) =>
		grantItems(owner, itemId, n, undefined, { cause: { origin: "unknown" } });
	const single = picked.pop();
	for (const itemId of picked) {
		const ids = await give(itemId, levels.length);
		for (const [i, _id] of ids.entries()) {
			await db.InventoryItemModel.updateOne(
				{ _id },
				{ $set: { level: levels[i] } }
			);
		}
	}
	await give(single, 1);
	console.log(JSON.stringify({ single, spare: picked }));
`;
const READ_COPIES = `
	const rows = await db.InventoryItemModel.find(
		{ userId: user._id },
		{ itemId: 1 }
	).lean();
	const copies = rows.map((row) => [String(row._id), String(row.itemId)]);
	console.log(JSON.stringify(copies));
`;
/** What the server's own job runner does, once. */
const WORK_JOBS = `
	const { runBulkJobs } = await import("./src/services/bulk-jobs/worker");
	console.log(JSON.stringify(await runBulkJobs()));
`;

interface Book {
	count: number;
	sections: { items: { itemId: string; owned: boolean }[] }[];
	total: number;
}

/** The JSON a few lines of server code print last. */
function ask<T>(what: string, code: string, extra: Record<string, string>): T {
	const out = inDatabase(what, code, extra);
	return JSON.parse(out.trim().split("\n").at(-1) ?? "") as T;
}

/** The demo player's copies: the item of each inventory id. */
const copiesOf = (key: string) =>
	new Map(ask<[string, string][]>("read copies", READ_COPIES, { KEY: key }));

async function read<T>(api: Api, path: string): Promise<T> {
	const { body, status } = await api.get<T>(path);
	expect(status, path).toBe(200);
	return body;
}

async function readBook(api: Api) {
	const book = await read<Book>(api, "/api/inventory/collection/me?view=book");
	const slotted = book.sections
		.flatMap(({ items }) => items)
		.filter(({ owned }) => owned)
		.map(({ itemId }) => itemId);
	const { count, total } = book;
	return { count, slotted: [...new Set(slotted)].sort(), total };
}

const itemsText = (n: number) => `${n} ${n === 1 ? "item" : "items"}`;
const itemOf = ({ item }: AutoSlotCopy) => item.itemId;
const xpOf = (copies: AutoSlotCopy[]) =>
	copies.reduce((sum, { xp }) => sum + xp, 0);
const tileOf = (dialog: Locator, { item }: AutoSlotCopy) =>
	dialog.getByRole("button", { name: `${item.quality} ${item.name}` });

/** Nothing here may ever touch a real player: a local site, a seeded one. */
async function expectDemoPlayer(api: Api, key: string) {
	expect(["127.0.0.1", "localhost"]).toContain(new URL(BASE_URL).hostname);
	const seeded = loadSeedIds().people.find((person) => person.key === key);
	const { profile } = await me(api);
	expect(profile.steamId).toBe(seeded?.steamId);
}

/** Opens the window from the book and waits for what it found. */
async function openChoices(page: Page, press: (on: Locator) => Promise<void>) {
	await press(page.getByRole("button", { exact: true, name: "Auto slot" }));
	const dialog = page.getByRole("dialog");
	await expect(
		dialog.getByRole("heading", { exact: true, name: "Auto slot" })
	).toBeVisible();
	return dialog;
}

test.beforeAll(() => {
	mkdirSync(SHOTS, { recursive: true });
});

// The worker takes every open job, so one after the other.
test.describe.configure({ mode: "default" });

for (const { name, role, size } of WALKS) {
	test(`Auto slot fills the book with spare copies (#1772, ${name})`, async ({
		browser,
	}) => {
		test.setTimeout(240_000);
		const key = ROLE_USERS[role];
		const touch = size.width < 768;
		const { api, context, page } = await openSession(browser, role, { touch });
		const press = (on: Locator) => (touch ? on.tap() : on.click());
		const shoot = async (step: string, at?: Locator) => {
			await at?.scrollIntoViewIfNeeded();
			if (!touch) {
				// No preview card of the tile under the mouse.
				await page.mouse.move(0, 0);
			}
			await page.waitForTimeout(600);
			await page.screenshot({
				animations: "disabled",
				path: join(SHOTS, `${step}-${name}.png`),
			});
		};
		await page.setViewportSize(size);
		await forceTheme(page, "dark");
		await expectDemoPlayer(api, key);

		const { single, spare } = ask<{ single: string; spare: string[] }>(
			"give spare copies",
			STOCK,
			{ KEY: key, LEVELS: JSON.stringify(LEVELS), NAMES: JSON.stringify(NAMES) }
		);
		await clearRewards(api);
		const copiesBefore = copiesOf(key);
		const bookBefore = await readBook(api);

		// What the server offers with the choices the window starts with.
		const offer = await read<AutoSlotPreview>(api, PREVIEW);
		const mine = offer.copies.filter((copy) => spare.includes(itemOf(copy)));
		expect(mine).toHaveLength(spare.length);
		const [kept] = mine;
		if (!kept) {
			throw new Error("nothing to keep back");
		}
		for (const { item, owned } of mine) {
			expect({ level: item.level, owned }).toEqual({
				level: Math.min(...LEVELS),
				owned: LEVELS.length,
			});
		}
		// "More than 1": never a last copy, so not the one there is one of.
		expect(offer.copies.filter(({ owned }) => owned < 2)).toEqual([]);
		expect(offer.copies.map(itemOf)).not.toContain(single);

		// 1. The button in the book.
		await page.goto("/collection");
		const total = page.getByText(BOOK_TOTAL);
		await expect(total).toHaveText(
			`${bookBefore.count} / ${bookBefore.total} items`
		);
		await shoot("01-book-button");

		// 2. The choices.
		const dialog = await openChoices(page, press);
		await expect(dialog.getByLabel("More than")).toHaveValue("1");
		await expect(
			dialog.getByText("Your last copy of an item always stays.")
		).toBeVisible();
		for (const all of ["All sections", "All rarities"]) {
			await expect(dialog.getByRole("button", { name: all })).toHaveAttribute(
				"aria-pressed",
				"true"
			);
		}
		const found = dialog
			.getByRole("status")
			.filter({ hasText: "can go into your book" });
		await expect(found).toContainText(
			`${itemsText(offer.copies.length)} can go into your book`
		);
		await expect(found.getByText(TOO_FEW)).toBeVisible();
		await shoot("02-choices");
		await shoot("02-choices-found", found);

		// 3. Each copy with its level, how many there are, each section's count.
		await press(
			dialog.getByRole("button", {
				name: `See the ${itemsText(offer.copies.length)}`,
			})
		);
		const heading = dialog.getByRole("heading", { level: 2 });
		const xpText = (copies: AutoSlotCopy[]) =>
			`${itemsText(copies.length)}, +${xpOf(copies).toLocaleString("en-US")} XP`;
		// The number is drawn and also written for screen readers: read the name.
		await expect(heading).toHaveAccessibleName(xpText(offer.copies));
		await expect(
			dialog.getByRole("button", { name: "will be slotted" })
		).toHaveCount(offer.copies.length);
		for (const copy of mine) {
			await expect(tileOf(dialog, copy)).toHaveAccessibleName(TILE_ON);
		}
		const section = offer.sections.find((one) => one.key === kept.sections[0]);
		const inSection = offer.copies.filter(
			(copy) => copy.sections[0] === section?.key
		).length;
		const group = dialog.getByRole("region", {
			exact: true,
			name: section?.title,
		});
		const counts = (n: number) =>
			group.getByText(`${n} of ${section?.missing} missing`);
		await expect(counts(inSection)).toBeVisible();
		await shoot("03-preview", heading);

		// 4. One copy stays with the player; the rest can come out again.
		await press(tileOf(dialog, kept));
		await expect(tileOf(dialog, kept)).toHaveAccessibleName(TILE_OFF);
		const used = offer.copies.filter(({ id }) => id !== kept.id);
		await expect(heading).toHaveAccessibleName(xpText(used));
		await expect(counts(inSection - 1)).toBeVisible();
		const warning = dialog.getByText("You can take them out again later.");
		await expect(warning).toBeVisible();
		const confirm = dialog.getByRole("button", {
			name: `Slot ${itemsText(used.length)}`,
		});
		await expect(confirm).toBeEnabled();
		await shoot("04-confirm", warning);

		// 5. A saved job with exactly the copies that were on, then its result.
		const answer = page.waitForResponse(
			(r) => r.url().endsWith(JOBS) && r.request().method() === "POST"
		);
		await press(confirm);
		const response = await answer;
		expect(response.status()).toBe(200);
		const sent = response.request().postDataJSON() as CollectionJobRequest;
		expect(sent.copies.map(({ id }) => id)).toEqual(used.map(({ id }) => id));
		expect(sent.rules.moreThan).toBe(1);
		const { job, started } = (await response.json()) as BulkJobStart;
		expect(started).toBe(true);
		await expect(dialog).toBeHidden();
		await expect(
			page.getByText(`Slotting items, 0 of ${used.length}`)
		).toBeVisible();
		await shoot("05-progress");
		const { worked } = ask<{ worked: number }>("work the job off", WORK_JOBS, {
			KEY: key,
		});
		expect(worked).toBeGreaterThan(0);
		await clearRewards(api);
		const slotted = `Slotted ${itemsText(used.length)}`;
		await expect(page.getByText(slotted)).toBeVisible({ timeout: 30_000 });
		await shoot("05-finished");

		// 6. Still there after a reload.
		await page.reload();
		await expect(page.getByText(slotted)).toBeVisible();
		await expect(total).toHaveText(
			`${bookBefore.count + used.length} / ${bookBefore.total} items`
		);
		await shoot("06-after-reload");
		await press(page.getByRole("button", { name: "See result" }));
		await expect(dialog.getByRole("heading", { name: slotted })).toBeVisible();
		const xp = xpOf(used);
		await expect(
			dialog.getByText("You got").getByTitle(`${xp.toLocaleString("en-US")} XP`)
		).toBeVisible();
		for (const copy of mine) {
			await expect(tileOf(dialog, copy).first()).toBeVisible({
				visible: copy !== kept,
			});
		}
		await shoot("06-result");
		const { detail } = await read<BulkJobView>(api, `/api/bulk-jobs/${job.id}`);
		expect(detail).toEqual({ kind: "collection", skipped: [], xp });
		await press(dialog.getByRole("button", { name: "Done" }));
		await expect(dialog).toBeHidden();

		// The book has the slotted items more, and nothing else.
		const bookAfter = await readBook(api);
		expect(bookAfter.count).toBe(bookBefore.count + used.length);
		expect(bookAfter.slotted).toEqual(
			[...bookBefore.slotted, ...used.map(itemOf)].sort()
		);
		// Only the confirmed copies are gone, and one of each item is left.
		const copiesAfter = copiesOf(key);
		const gone = [...copiesBefore.keys()].filter((id) => !copiesAfter.has(id));
		expect(gone.sort()).toEqual(used.map(({ id }) => id).sort());
		const left = new Set(copiesAfter.values());
		expect(used.map(itemOf).filter((itemId) => !left.has(itemId))).toEqual([]);

		// 7. Right after it, only the item that was kept back is offered.
		const again = await read<AutoSlotPreview>(api, PREVIEW);
		expect(again.copies.map(({ id }) => id)).toEqual([kept.id]);
		await openChoices(page, press);
		await expect(found).toContainText("1 item can go into your book");
		await press(dialog.getByRole("button", { name: "See the 1 item" }));
		await expect(tileOf(dialog, kept)).toBeVisible();
		await expect(
			dialog.getByRole("button", { name: "will be slotted" })
		).toHaveCount(1);
		await shoot("07-run-again");

		// 8. A slotted item is taken out by hand: the same copy is back.
		const [first] = used;
		if (!first) {
			throw new Error("nothing was slotted");
		}
		await page.goto(`/collection?item=${itemOf(first)}`);
		await press(
			page
				.getByRole("button", {
					name: `${first.item.quality} ${first.item.name}`,
				})
				.first()
		);
		await expect(
			dialog.getByRole("heading", { name: "Take it out of your book?" })
		).toBeVisible();
		await shoot("08-take-out");
		await press(dialog.getByRole("button", { exact: true, name: "Take out" }));
		await expect(dialog).toBeHidden();
		await expect(total).toHaveText(
			`${bookBefore.count + used.length - 1} / ${bookBefore.total} items`
		);
		expect([...copiesOf(key).keys()]).toContain(first.id);

		// 9. The rest at once, as a saved job. Older entries kept no copy.
		await press(page.getByRole("button", { exact: true, name: "Take out" }));
		await press(dialog.getByRole("button", { name: "Choose everything" }));
		await shoot("09-take-out-many");
		await press(
			dialog.getByRole("button", {
				name: `Take out ${itemsText(used.length - 1)}`,
			})
		);
		await expect(dialog).toBeHidden();
		ask("work the job off", WORK_JOBS, { KEY: key });
		await expect(
			page.getByText(`Taken out ${itemsText(used.length - 1)}`)
		).toBeVisible({ timeout: 30_000 });
		await page.reload();
		await expect(total).toHaveText(
			`${bookBefore.count} / ${bookBefore.total} items`
		);
		await shoot("09-after-reload");
		expect([...copiesOf(key).keys()].sort()).toEqual(
			[...copiesBefore.keys()].sort()
		);
		await context.close();
	});
}
