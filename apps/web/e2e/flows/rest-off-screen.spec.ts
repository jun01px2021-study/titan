// An animation that runs for ever holds still while it is off screen, and goes
// on when it scrolls into view (#1819): long pages ran a hundred unseen ones.
import { expect, test } from "@playwright/test";

import { BASE_URL } from "../env";
import { routeDemoCdn } from "../fixtures";

test("an endless animation rests while it is off screen (#1819)", async ({
	browser,
}) => {
	const context = await browser.newContext({
		baseURL: BASE_URL,
		reducedMotion: "no-preference",
		storageState: { cookies: [], origins: [] },
		viewport: { height: 900, width: 1440 },
	});
	await context.addCookies([
		{
			name: "titan-look",
			url: BASE_URL,
			value: "accent%3Dtitan%26lite%3Doff",
		},
	]);
	const page = await context.newPage();
	await routeDemoCdn(page);
	await page.goto("/search");
	// The page's own code takes away what it did not draw when it starts, seconds
	// later on a busy machine. So the boxes go in again while they are missing.
	const addBoxes = () =>
		page.evaluate(() => {
			if (document.querySelector("#e2e-low")) {
				return;
			}
			const add = (id: string) => {
				const box = document.createElement("div");
				box.className = "e2e-box";
				box.id = id;
				box.append(document.createElement("i"));
				return box;
			};
			const style = document.createElement("style");
			style.textContent = `
				@keyframes e2e-move { to { transform: translateX(40px) } }
				.e2e-gap { height: 4000px }
				.e2e-box { width: 100px; height: 100px }
				.e2e-box i { display: block; width: 10px; height: 10px; animation: e2e-move 1s infinite }
			`;
			const gap = document.createElement("div");
			gap.className = "e2e-gap";
			const holder = document.createElement("div");
			holder.append(style, add("e2e-top"), gap, add("e2e-low"));
			document.body.prepend(holder);
		});
	const state = (id: string) =>
		page.evaluate(
			(box) =>
				document.querySelector(`#${box} i`)?.getAnimations()[0]?.playState,
			id
		);

	await expect
		.poll(
			async () => {
				await addBoxes();
				return state("e2e-low");
			},
			{ timeout: 30_000 }
		)
		.toBe("paused");
	expect(await state("e2e-top")).toBe("running");

	await page.locator("#e2e-low").scrollIntoViewIfNeeded();
	await expect.poll(() => state("e2e-low")).toBe("running");
	await expect.poll(() => state("e2e-top")).toBe("paused");
	await context.close();
});
