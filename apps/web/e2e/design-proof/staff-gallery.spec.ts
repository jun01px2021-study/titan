// Screenshots from players (#426, #2002): staff see the picture large with
// Accept and Reject beside it. As a moderator, an admin and root, on a phone, a
// tablet and a desktop, light and dark. The picture waits in a bucket that this
// walk runs itself, so a test that starts again sends a new one.
import { randomUUID } from "node:crypto";

import { GALLERY_SUBMISSION_FIELDS as FIELDS } from "@hype/contracts/gallery-submissions";
import { expect, test } from "@playwright/test";

import { BASE_URL } from "../env";
import { runId } from "../flows/helpers";
import { SLOW } from "../social-proof/kit";
import {
	drawPicture,
	type PictureStore,
	startPictureStore,
} from "../social-proof/picture-store";
import { enter } from "./kit";
import {
	enterAs,
	expectNoFaults,
	MINUTES,
	misfits,
	STAFF,
	shoot,
} from "./staff-kit";

test.describe.configure({ mode: "default" });

const SENDER = "u18";
/** The button, not the "Accepted" list; its shortcut is in the name. */
const ACCEPT = /^Accept(?!ed)/;
const REJECT = /^Reject/;

let store: PictureStore;
let caption = "";
test.beforeAll(async () => {
	store = await startPictureStore();
	caption = "";
});
test.afterAll(async () => {
	await store.close();
});

for (const role of STAFF) {
	test(`${role} reviews: a player's screenshot with its answer beside it`, async ({
		browser,
	}) => {
		test.setTimeout(5 * MINUTES);
		if (!caption) {
			const words = `Last point, run ${runId()}`;
			const { context } = await enterAs(browser, SENDER);
			const res = await context.request.post("/api/gallery/submissions", {
				headers: { "idempotency-key": randomUUID(), origin: BASE_URL },
				multipart: {
					[FIELDS.caption]: words,
					[FIELDS.file]: {
						buffer: drawPicture(words),
						mimeType: "image/png",
						name: "20250121193411_1.png",
					},
					[FIELDS.own]: "true",
					[FIELDS.year]: "2025",
				},
			});
			expect(res.ok(), await res.text()).toBe(true);
			await context.close();
			caption = words;
		}
		const { page } = await enter(browser, role);
		await page.goto("/admin/gallery");
		const picture = page
			.getByRole("button", { name: "Open the screenshot full size" })
			.locator("img");
		await expect(picture).toBeVisible(SLOW);
		await expect
			.poll(
				() =>
					picture.evaluate((node) => (node as HTMLImageElement).naturalWidth),
				SLOW
			)
			.toBeGreaterThan(0);
		const accept = page.getByRole("button", { name: ACCEPT });
		await expect(accept).toBeVisible();
		await expect(page.getByRole("button", { name: REJECT })).toBeVisible();
		const faults = await misfits(page, "gallery", accept);
		await shoot(page, `2002-${role}-gallery`, picture);
		expectNoFaults(faults);
	});
}
