// A like and a comment by a second player show on an open feed without a
// reload (#1567), at desktop 1440 and phone 390, and the feed is not fetched
// again for them. With E2E_PROOF_SHOTS=1 (e2e-one.yml) it also attaches
// shots, as close proof.
import { expect, test } from "@playwright/test";

import { forceTheme } from "../fixtures";
import { type Api, clearRewards, openSession, runId } from "./helpers";
import { expectQuiet, watchRedraws } from "./redraws";

const SHOTS = process.env.E2E_PROOF_SHOTS === "1";

const SIZES = [
	{ height: 900, width: 1440 },
	{ height: 844, width: 390 },
] as const;

async function likeAndAnswer(api: Api, id: string) {
	const like = await api.send("PUT", `/api/social/posts/${id}/like`, {
		liked: true,
	});
	expect(like.status).toBe(200);
	const comment = await api.send("POST", `/api/social/posts/${id}/comments`, {
		content: `Count me in ${runId()}`,
	});
	expect(comment.status).toBe(201);
}

for (const size of SIZES) {
	test(`another player's like and comment show on an open feed (#1567, ${size.width})`, async ({
		browser,
	}, info) => {
		const reader = await openSession(browser, "user");
		const first = await openSession(browser, "admin");
		const second = await openSession(browser, "user2");
		const { page } = reader;
		const made = await reader.api.send<{ post: { id: string } }>(
			"POST",
			"/api/social/posts",
			{ content: `Who plays tonight? ${runId()}` }
		);
		expect(made.status).toBe(201);
		const { id } = made.body.post;
		await likeAndAnswer(first.api, id);

		await page.setViewportSize(size);
		await forceTheme(page, "dark");
		await clearRewards(reader.api);
		await watchRedraws(page);
		await page.goto("/activity");
		await expectQuiet(page);
		await page.getByRole("tab", { name: "Recent" }).click();
		const card = page.locator(`main #post-${id}`);
		const likes = card.locator("[data-like-count]");
		// The tab swaps the list for its own: the card found first can leave.
		await expect(() => card.scrollIntoViewIfNeeded({ timeout: 2000 })).toPass({
			timeout: 20_000,
		});
		await expect(likes).toHaveAttribute("title", "1 like");
		await expect(card.getByRole("button", { name: "1 comment" })).toBeVisible();
		await page
			.waitForLoadState("networkidle", { timeout: 5000 })
			.catch(() => undefined);
		const look = async (what: string) => {
			if (SHOTS) {
				await info.attach(`1567-${what}-${size.width}.png`, {
					body: await page.screenshot(),
					contentType: "image/png",
				});
			}
		};
		await look("before");

		// From here on nothing reloads: a page load or a feed read would show.
		const reads: string[] = [];
		page.on("request", (request) => {
			const { pathname } = new URL(request.url());
			if (request.isNavigationRequest() || pathname === "/api/social/feed") {
				reads.push(pathname);
			}
		});
		await likeAndAnswer(second.api, id);
		await expect(likes).toHaveAttribute("title", "2 likes");
		const comments = card.getByRole("button", { name: "2 comments" });
		await expect(comments).toBeVisible();
		// Both rolled up to the new number, in place.
		for (const count of [likes, comments]) {
			await expect(count.locator(".roll")).toHaveAttribute("data-dir", "up");
		}
		await look("after");
		expect(reads).toEqual([]);

		await reader.api.send("DELETE", `/api/social/posts/${id}`);
		await Promise.all(
			[reader, first, second].map(({ context }) => context.close())
		);
	});
}
