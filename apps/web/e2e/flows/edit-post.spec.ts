// "Edit" on a post (#1574): the composer it was written in, over the page.
import {
	expect,
	type Locator,
	type Page,
	type TestInfo,
	test,
} from "@playwright/test";

import { DEMO_CDN } from "../env";
import { type Api, openSession, runId } from "./helpers";

const SIZES = [
	{ height: 900, width: 1440 },
	{ height: 844, width: 390 },
] as const;

interface PostAnswer {
	post: { editedAt: string | null; id: string; message: string };
}

/** A player may post five times a minute; these tests write six posts. */
const write = async (api: Api, content: string) => {
	let id = "";
	await expect(async () => {
		const made = await api.send<PostAnswer>("POST", "/api/social/posts", {
			content,
		});
		expect(made.status).toBeLessThan(300);
		({ id } = made.body.post);
	}).toPass({ intervals: [5000], timeout: 70_000 });
	return id;
};
const read = async (api: Api, id: string) =>
	(await api.get<PostAnswer>(`/api/social/posts/${id}`)).body.post;

test("saved without a change, a post stays exactly as it was", async ({
	browser,
}) => {
	const { api, page } = await openSession(browser, "user");
	const text = `*Odd* spacing ${runId()}\n\n\n- one\n* two`;
	const id = await write(api, text);
	const before = await read(api, id);
	await page.goto(`/activity/${id}?edit=1`);
	const dialog = page.getByRole("dialog", { name: "Edit post" });
	await expect(dialog.getByRole("textbox").first()).toContainText("spacing");
	await dialog.getByRole("button", { exact: true, name: "Save" }).click();
	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL(new RegExp(`/activity/${id}$`, "u"));
	// The post is not opened again in a window over its own page.
	await expect(page.getByRole("dialog")).toHaveCount(0);
	const after = await read(api, id);
	expect(after.message).toBe(before.message);
	expect(after.editedAt).toBe(before.editedAt);
});

for (const size of SIZES) {
	test(`an edit from the menu shows in place, and closing asks first (${size.width})`, async ({
		browser,
	}) => {
		const { api, page } = await openSession(browser, "user");
		await page.setViewportSize(size);
		const text = `Before ${runId()}`;
		const id = await write(api, text);
		await page.goto(`/activity/${id}`);
		const card = page.locator(`#post-${id}`);
		const edit = page.getByText("Edit", { exact: true });
		await expect(async () => {
			if (!(await edit.isVisible())) {
				await card.getByRole("button", { name: "Post actions" }).click();
			}
			await expect(edit).toBeVisible({ timeout: 3000 });
		}).toPass({ timeout: 20_000 });
		await edit.click();
		const dialog = page.getByRole("dialog", { name: "Edit post" });
		const box = dialog.getByRole("textbox").first();
		await expect(box).toContainText(text);
		await box.click();
		await page.keyboard.press("ControlOrMeta+End");
		await page.keyboard.type(" and after");

		// Closing with changes asks; saying no keeps them.
		await dialog.getByRole("button", { name: "Cancel" }).click();
		const ask = page.getByRole("alertdialog", {
			name: "Discard your changes?",
		});
		await expect(ask).toBeVisible();
		await ask.getByRole("button", { name: "Cancel" }).click();
		await expect(box).toContainText(`${text} and after`);

		await dialog.getByRole("button", { exact: true, name: "Save" }).click();
		await expect(dialog).toBeHidden();
		await expect(card).toContainText(`${text} and after`);
		expect((await read(api, id)).message).toBe(`${text} and after`);
	});
}

test("a comment is edited in the box it was written in", async ({
	browser,
}) => {
	const { api, page } = await openSession(browser, "user");
	const id = await write(api, `A post to answer ${runId()}`);
	const text = `First words ${runId()}`;
	const made = await api.send("POST", `/api/social/posts/${id}/comments`, {
		content: text,
	});
	expect(made.status).toBeLessThan(300);
	await page.goto(`/activity/${id}`);
	const edit = page.getByText("Edit", { exact: true });
	await expect(async () => {
		if (!(await edit.isVisible())) {
			await page.getByRole("button", { name: "Comment actions" }).click();
		}
		await expect(edit).toBeVisible({ timeout: 3000 });
	}).toPass({ timeout: 20_000 });
	await edit.click();
	const dialog = page.getByRole("dialog", { name: "Edit comment" });
	const box = dialog.getByRole("textbox").first();
	await expect(box).toContainText(text);
	await box.click();
	await page.keyboard.press("ControlOrMeta+End");
	await page.keyboard.type(" and more");

	// Closing with changes asks first; saying no keeps them.
	await dialog.getByRole("button", { name: "Cancel" }).click();
	const ask = page.getByRole("alertdialog", { name: "Discard your changes?" });
	await ask.getByRole("button", { name: "Cancel" }).click();
	await expect(box).toContainText(`${text} and more`);
	await dialog.getByRole("button", { exact: true, name: "Save" }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByText(`${text} and more`)).toBeVisible();
});

const picture = (name: string) => `${DEMO_CDN}/avatars/${name}.svg`;
const [FIRST, SECOND, THIRD, ADDED] = ["00", "01", "02", "03"].map(picture);
/** One dot, enough for a file that is a picture. */
const PNG = Buffer.from(
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
	"base64"
);

/** The test server has no picture storage: every upload is stored as ADDED. */
async function fakeStorage(page: Page) {
	await page.route("**/api/media/uploads/status", (route) =>
		route.fulfill({
			json: {
				enabled: true,
				limits: {
					animatedBytes: 5_000_000,
					perDay: 100,
					perHour: 30,
					stillBytes: 8_000_000,
				},
			},
		})
	);
	await page.route("**/api/media/uploads", (route) =>
		route.fulfill({
			json: {
				animated: false,
				bytes: PNG.length,
				height: 64,
				id: "added",
				type: "image/webp",
				url: ADDED,
				width: 64,
			},
			status: 201,
		})
	);
}

/** The addresses of a saved post's pictures, in their order. */
const PICTURE = /!\[\]\((\S+)\)/gu;
const picturesIn = async (api: Api, id: string) =>
	Array.from((await read(api, id)).message.matchAll(PICTURE), ([, url]) => url);

const middle = async (card: Locator) => {
	const box = await card.boundingBox();
	if (!box) {
		throw new Error("The picture is not on the page");
	}
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** Drags a card past another: a mouse at once, a finger after a hold. */
async function dragPast(
	page: Page,
	card: Locator,
	onto: Locator,
	touch: boolean
) {
	const from = await middle(card);
	const to = await middle(onto);
	const past = to.x + Math.sign(to.x - from.x) * 12;
	const steps = Array.from(
		{ length: 10 },
		(_, i) => from.x + ((past - from.x) * (i + 1)) / 10
	);
	if (!touch) {
		await page.mouse.move(from.x, from.y);
		await page.mouse.down();
		for (const x of steps) {
			await page.mouse.move(x, from.y);
		}
		// The card moves with the next frame.
		await page.waitForTimeout(100);
		await page.mouse.up();
		return;
	}
	const cdp = await page.context().newCDPSession(page);
	const finger = (type: "touchEnd" | "touchMove" | "touchStart", x?: number) =>
		cdp.send("Input.dispatchTouchEvent", {
			touchPoints: x === undefined ? [] : [{ x, y: from.y }],
			type,
		});
	await finger("touchStart", from.x);
	await expect(card).toHaveAttribute("data-dragging", "true");
	for (const x of steps) {
		await finger("touchMove", x);
	}
	await page.waitForTimeout(100);
	await finger("touchEnd");
	await cdp.detach();
}

/** Proof pictures for the issue, light and dark, beside the test's output. */
async function shoot(page: Page, info: TestInfo, name: string) {
	for (const theme of ["light", "dark"]) {
		await page.evaluate((on) => {
			const root = document.documentElement;
			root.classList.remove("light", "dark");
			root.classList.add(on);
			root.style.colorScheme = on;
		}, theme);
		// The colours fade over.
		await page.waitForTimeout(300);
		await page.screenshot({ path: info.outputPath(`${name}-${theme}.png`) });
	}
}

for (const size of SIZES) {
	const touch = size.width < 500;
	test(`pictures are moved, taken out and added in an edit (${size.width})`, async ({
		browser,
	}, info) => {
		test.setTimeout(180_000);
		const { api, page } = await openSession(browser, "user", { touch });
		await page.setViewportSize(size);
		await fakeStorage(page);
		const text = `Pictures ${runId()}`;
		const all = [FIRST, SECOND, THIRD].map((url) => `![](${url})`);
		const id = await write(api, [text, ...all].join("\n\n"));
		const dialog = page.getByRole("dialog", { name: "Edit post" });
		const cards = dialog
			.getByRole("list", { name: "Pictures to post" })
			.getByRole("listitem");
		const shown = () =>
			cards
				.locator("img")
				.evaluateAll((images) =>
					images.map((img) => (img as HTMLImageElement).src)
				);
		await page.goto(`/activity/${id}?edit=1`);
		await expect(cards).toHaveCount(3);
		await expect.poll(shown).toEqual([FIRST, SECOND, THIRD]);
		// The opening motion moves the cards.
		await page.waitForTimeout(600);

		// Drag: the first picture past the second.
		await dragPast(page, cards.nth(0), cards.nth(1), touch);
		await expect.poll(shown).toEqual([SECOND, FIRST, THIRD]);

		// Escape in the middle of a drag puts it back and leaves the window open.
		if (!touch) {
			const from = await middle(cards.nth(0));
			const to = await middle(cards.nth(2));
			await page.mouse.move(from.x, from.y);
			await page.mouse.down();
			await page.mouse.move(to.x + 12, to.y, { steps: 5 });
			await expect.poll(shown).toEqual([FIRST, THIRD, SECOND]);
			await page.keyboard.press("Escape");
			await page.mouse.up();
			await expect.poll(shown).toEqual([SECOND, FIRST, THIRD]);
			await expect(dialog).toBeVisible();
		}

		// The buttons: on a phone they show without a pointer over the card.
		const later = cards
			.nth(1)
			.getByRole("button", { name: "Move picture 2 later" });
		if (touch) {
			await expect(later.locator("..")).toHaveCSS("opacity", "1");
			await later.tap();
		} else {
			await cards.nth(1).hover();
			await expect(later.locator("..")).toHaveCSS("opacity", "1");
			await later.click();
		}
		await expect.poll(shown).toEqual([SECOND, THIRD, FIRST]);
		await shoot(page, info, "moved");

		await dialog.getByRole("button", { name: "Remove picture 2" }).click();
		await expect.poll(shown).toEqual([SECOND, FIRST]);

		// A new one goes last.
		await dialog.getByRole("textbox").first().click();
		await dialog.getByRole("button", { exact: true, name: "Image" }).click();
		await page
			.locator('input[type="file"][multiple]')
			.last()
			.setInputFiles({ buffer: PNG, mimeType: "image/png", name: "new.png" });
		await expect(cards).toHaveCount(3);
		await expect(cards.nth(2)).toHaveAttribute("data-picture", "done");

		await dialog.getByRole("button", { exact: true, name: "Save" }).click();
		await expect(dialog).toBeHidden();
		await expect(page).toHaveURL(new RegExp(`/activity/${id}$`, "u"));
		await expect(page.getByRole("dialog")).toHaveCount(0);
		expect(await picturesIn(api, id)).toEqual([SECOND, FIRST, ADDED]);

		// A reload shows the same, on the post and in its edit window.
		await page.goto(`/activity/${id}?edit=1`);
		await expect.poll(shown).toEqual([SECOND, FIRST, ADDED]);
		await expect(dialog.getByRole("textbox").first()).toContainText(text);
		await shoot(page, info, "saved");
	});
}
