// Art contests (#404): staff set one up, players send in a picture and vote,
// an admin confirms the winner, and the art is on the home page or in the shop.
import { type Browser, expect, type Page, test } from "@playwright/test";

import type { SessionRole } from "../env";
import { type Api, clickUntil, me, runId } from "../flows/helpers";
import { DESKTOP, PHONE, shoot as shootPage } from "../new-marks/kit";
import { SLOW, write } from "../social-proof/kit";
import {
	MEDIA,
	type PictureStore,
	startPictureStore,
} from "../social-proof/picture-store";
import { dialogWith, enter, giveReason, shoot } from "./kit";

// In order: both contests keep their pictures at the same address.
test.describe.configure({ mode: "default" });

const DAY = 86_400_000;
const ADMIN = "/api/contests/admin";
const REASON = "This picture is not your own work.";

interface Contest {
	description: string;
	id: string;
	phase: string;
	submissionsStartAt: string;
	title: string;
	type: "avatarFrame" | "banner";
	votingEndsAt: string;
	votingStartsAt: string;
}

let store: PictureStore;
test.beforeAll(async () => {
	store = await startPictureStore();
});
test.afterAll(async () => {
	await store.close();
});

/** A demo player whose browser gets the uploaded pictures from the store. */
async function player(browser: Browser, role: SessionRole) {
	const session = await enter(browser, role);
	await session.page.route(`${MEDIA}/uploads/**`, (route) => {
		const key = new URL(route.request().url()).pathname.slice(1);
		const body = store.open(key);
		return body
			? route.fulfill({ body, contentType: "image/webp" })
			: route.fulfill({ status: 404 });
	});
	return session;
}

/** A sunset over hills, or a ring with a see-through middle. */
async function paint(
	page: Page,
	type: Contest["type"],
	hue: number
): Promise<Buffer> {
	const url = await page.evaluate(
		([kind, base]) => {
			const wide = kind === "banner";
			const canvas = document.createElement("canvas");
			canvas.width = wide ? 1600 : 512;
			canvas.height = wide ? 700 : 512;
			const { height, width } = canvas;
			const pen = canvas.getContext("2d") as CanvasRenderingContext2D;
			const sky = pen.createLinearGradient(0, 0, 0, height);
			sky.addColorStop(0, `hsl(${base} 70% 25%)`);
			sky.addColorStop(1, `hsl(${Number(base) + 50} 90% 62%)`);
			if (wide) {
				pen.fillStyle = sky;
				pen.fillRect(0, 0, width, height);
				pen.fillStyle = "hsl(45 100% 80%)";
				pen.beginPath();
				pen.arc(1150, 380, 110, 0, Math.PI * 2);
				pen.fill();
				for (const [layer, top] of [420, 500, 590].entries()) {
					pen.fillStyle = `hsl(${base} 45% ${22 - layer * 7}%)`;
					pen.beginPath();
					pen.moveTo(0, height);
					for (let x = 0; x <= width; x += 20) {
						pen.lineTo(x, top + Math.sin(x / (150 + layer * 60) + layer) * 50);
					}
					pen.lineTo(width, height);
					pen.fill();
				}
			} else {
				pen.strokeStyle = sky;
				pen.lineWidth = 44;
				pen.beginPath();
				pen.arc(256, 256, 226, 0, Math.PI * 2);
				pen.stroke();
			}
			return canvas.toDataURL("image/png");
		},
		[type, hue] as const
	);
	return Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
}

/** Staff set the contest up with the form; it is open at once. */
async function setUp(
	page: Page,
	api: Api,
	type: Contest["type"],
	title: string
): Promise<Contest> {
	await page.goto("/admin/contests");
	const form = page.getByRole("dialog").filter({ hasText: "New art contest" });
	await clickUntil(page.getByRole("button", { name: "New contest" }), form);
	if (type === "avatarFrame") {
		await form.getByRole("combobox", { name: "Type" }).click();
		await page.getByRole("option", { name: "Avatar frame" }).click();
	}
	await form.getByLabel("Title", { exact: true }).fill(title);
	await form
		.getByLabel("Description")
		.fill("Draw what a winter evening on your favourite map looks like.");
	await form.getByRole("button", { name: /^2 weeks/u }).click();
	await form.getByRole("button", { name: /^1 week/u }).click();
	await shoot(page, `404-${type}-staff-form`);
	await form.getByRole("button", { exact: true, name: "Save" }).click();
	await expect(page.getByRole("heading", { name: title })).toBeVisible(SLOW);
	const { body } = await api.get<{ items: Contest[] }>("/api/contests");
	const made = body.items.find((contest) => contest.title === title);
	expect(made?.phase).toBe("submissions");
	return made as Contest;
}

/** Moves the dates, as staff may while a contest runs. */
async function move(
	api: Api,
	id: string,
	dates: Partial<Pick<Contest, "votingEndsAt" | "votingStartsAt">>
): Promise<void> {
	const { body } = await api.get<Contest>(`/api/contests/${id}`);
	await write(api, "PUT", `${ADMIN}/${id}`, {
		description: body.description,
		submissionsStartAt: body.submissionsStartAt,
		title: body.title,
		type: body.type,
		votingEndsAt: body.votingEndsAt,
		votingStartsAt: body.votingStartsAt,
		...dates,
	});
}

const inMs = (ms: number) => new Date(Date.now() + ms).toISOString();

async function endVoting(api: Api, id: string): Promise<void> {
	await move(api, id, { votingEndsAt: inMs(3000) });
	await expect
		.poll(
			async () => (await api.get<Contest>(`/api/contests/${id}`)).body.phase,
			SLOW
		)
		.toBe("finished");
}

/** Sends in a picture with the form of the contest page. */
async function sendIn(
	page: Page,
	{ id, type }: Contest,
	title: string,
	hue: number,
	shot?: string
): Promise<void> {
	await page.goto(`/contests/${id}`);
	const form = page.getByRole("dialog").filter({ hasText: "Send in only art" });
	await clickUntil(
		page.getByRole("button", { name: "Send in your picture" }),
		form
	);
	await form.getByLabel("Title", { exact: true }).fill(title);
	await form.locator('input[type="file"]').setInputFiles({
		buffer: await paint(page, type, hue),
		mimeType: "image/png",
		name: "winter.png",
	});
	await expect(form.getByAltText("Your upload")).toBeVisible(SLOW);
	if (shot) {
		await shoot(page, shot);
	}
	await form.getByRole("button", { exact: true, name: "Send in" }).click();
	await expect(
		page.getByRole("heading", { name: "Your picture is in" })
	).toBeVisible(SLOW);
}

const entryOf = (page: Page, title: string) =>
	page
		.getByRole("listitem")
		.filter({ has: page.getByRole("heading", { exact: true, name: title }) });

/** The admin's step at the end; the list then says it is confirmed. */
async function confirm(page: Page, contest: string, entry: string) {
	await page.goto("/admin/contests");
	const row = page
		.getByRole("listitem")
		.filter({ has: page.getByRole("heading", { name: contest }) });
	await expect(row.getByText("Winner to confirm")).toBeVisible(SLOW);
	const question = dialogWith(page, `Confirm ${entry} by`);
	await clickUntil(
		row.getByRole("button", { name: `Confirm ${entry} as the winner` }),
		question
	);
	await question.getByRole("button", { exact: true, name: "Confirm" }).click();
	await expect(row.getByText(/^Confirmed /u)).toBeVisible(SLOW);
	return row;
}

test("a banner contest, from its form to the home page", async ({
	browser,
}) => {
	test.setTimeout(420_000);
	const run = runId();
	const title = `Winter on the wall ${run}`;
	const winning = `Last light ${run}`;
	const staff = await player(browser, "mod");
	const artist = await player(browser, "user2");
	const voter = await player(browser, "user");
	const contest = await setUp(staff.page, staff.api, "banner", title);
	await shoot(staff.page, "404-banner-staff-list");

	const first = `First try ${run}`;
	await sendIn(artist.page, contest, first, 215, "404-banner-entry-form");
	await sendIn(voter.page, contest, `Red hills ${run}`, 340);
	// The picture stays, the title changes.
	const change = artist.page
		.getByRole("dialog")
		.filter({ hasText: "Change your picture" });
	await clickUntil(
		artist.page.getByRole("button", { exact: true, name: "Change" }),
		change
	);
	await change.getByLabel("Title", { exact: true }).fill(winning);
	await change.getByRole("button", { exact: true, name: "Send in" }).click();
	await expect(entryOf(artist.page, winning)).toBeVisible(SLOW);
	await expect(entryOf(artist.page, first)).toHaveCount(0);
	await artist.page.reload();
	await expect(entryOf(artist.page, winning)).toBeVisible(SLOW);
	await shoot(artist.page, "404-banner-sent-in");

	await move(staff.api, contest.id, { votingStartsAt: inMs(-1000) });
	await voter.page.reload();
	const entry = entryOf(voter.page, winning);
	const vote = entry.getByRole("button", { name: `Vote for ${winning}` });
	const voted = entry.getByRole("button", { name: /^You voted for/u });
	await expect(vote).toBeVisible(SLOW);
	await clickUntil(vote, voted);
	// Nobody sees a count yet, and nobody votes for their own picture.
	await expect(voter.page.getByText(/^\d+ votes?$/u)).toHaveCount(0);
	const own = entryOf(voter.page, `Red hills ${run}`);
	await expect(own.getByText("Your entry")).toBeVisible();
	await expect(own.getByRole("button", { name: /^Vote for/u })).toHaveCount(0);
	await voter.page.reload();
	await expect(voted).toBeVisible(SLOW);
	await shoot(voter.page, "404-banner-voting", entry);

	await endVoting(staff.api, contest.id);
	const admin = await player(browser, "admin");
	await confirm(admin.page, title, winning);
	await shoot(admin.page, "404-banner-staff-confirmed");
	await voter.page.reload();
	const winner = voter.page.getByRole("region", { name: "Winner" });
	await expect(winner).toContainText(winning, SLOW);
	await expect(winner).toContainText("1 vote. This picture was put on");
	await shoot(voter.page, "404-banner-winner");
	await voter.page.goto("/contests");
	const { name } = (await me(artist.api)).user;
	await expect(
		voter.page.getByRole("link").filter({ hasText: title })
	).toContainText(`Won by ${name}`, SLOW);
	await shoot(voter.page, "404-contest-list");

	// The home page is a shared copy for a moment.
	const card = voter.page
		.getByText(`${winning} by ${name} won the community`)
		.filter({ visible: true })
		.first();
	const cards = voter.page.getByRole("region", { name: "Site announcement" });
	await expect(async () => {
		await voter.page.goto("/");
		await expect(cards.first()).toBeVisible({ timeout: 15_000 });
		// One announcement is up at a time, and the site-wide one comes first.
		const before = cards.filter({ hasNotText: winning });
		if ((await before.count()) > 0) {
			await before.getByRole("button", { name: "Dismiss" }).click();
		}
		await expect(card).toBeVisible({ timeout: 5000 });
	}).toPass({ timeout: 120_000 });
	const suite = "design-proof";
	await shootPage(voter.page, "404-banner-home", [DESKTOP], {
		at: card,
		suite,
	});
	// A phone has no right column: a small button in the corner opens the card.
	await voter.page.setViewportSize(PHONE);
	await clickUntil(
		voter.page.getByRole("button", {
			exact: true,
			name: `Announcement: ${title}`,
		}),
		card
	);
	await shootPage(voter.page, "404-banner-home", [PHONE], { suite });
	await voter.page.setViewportSize(DESKTOP);
	await artist.page.goto("/notifications");
	await expect(
		artist.page.getByText("You won the art contest").first()
	).toBeVisible(SLOW);
	await shoot(artist.page, "404-winner-told");
	for (const { context } of [staff, artist, voter, admin]) {
		await context.close();
	}
});

test("a frame contest: one entry is removed, the winner gets the frame", async ({
	browser,
}) => {
	test.setTimeout(420_000);
	const run = runId();
	const title = `Frames for winter ${run}`;
	const winning = `Ice ring ${run}`;
	const staff = await player(browser, "mod");
	const artist = await player(browser, "user2");
	const other = await player(browser, "user");
	const contest = await setUp(staff.page, staff.api, "avatarFrame", title);
	await sendIn(artist.page, contest, winning, 190);
	const copied = `Copied ring ${run}`;
	await sendIn(other.page, contest, copied, 20);

	await staff.page.reload();
	const row = staff.page
		.getByRole("listitem")
		.filter({ has: staff.page.getByRole("heading", { name: title }) });
	const remove = row.getByRole("button", { name: `Remove ${copied}` });
	await clickUntil(row.getByRole("button", { name: "Show entries" }), remove);
	await shoot(staff.page, "404-frame-staff-entries", remove);
	await remove.click();
	await giveReason(staff.page, `Remove ${copied}?`, REASON, "Remove");
	await expect(remove).toHaveCount(0, SLOW);
	await other.page.reload();
	await expect(other.page.getByText(`Reason: ${REASON}`)).toBeVisible(SLOW);
	await expect(entryOf(other.page, copied)).toHaveCount(0);
	await shoot(other.page, "404-frame-removed");

	await move(staff.api, contest.id, {
		votingEndsAt: inMs(DAY),
		votingStartsAt: inMs(-1000),
	});
	await other.page.reload();
	const entry = entryOf(other.page, winning);
	await clickUntil(
		entry.getByRole("button", { name: `Vote for ${winning}` }),
		entry.getByRole("button", { name: /^You voted for/u })
	);
	await endVoting(staff.api, contest.id);
	const admin = await player(browser, "admin");
	await confirm(admin.page, title, winning);

	await artist.page.reload();
	const frame = artist.page.getByRole("button", {
		name: "See the avatar frame",
	});
	await expect(frame).toBeVisible(SLOW);
	await shoot(artist.page, "404-frame-winner");
	await frame.click();
	await expect(
		artist.page.getByRole("heading", { level: 1, name: winning })
	).toBeVisible(SLOW);
	await shoot(artist.page, "404-frame-shop-item");
	await artist.page.goto("/inventory");
	const tile = artist.page.getByRole("button", { name: winning }).first();
	await expect(tile).toBeVisible(SLOW);
	await shoot(artist.page, "404-frame-backpack");
	for (const { context } of [staff, artist, other, admin]) {
		await context.close();
	}
});
