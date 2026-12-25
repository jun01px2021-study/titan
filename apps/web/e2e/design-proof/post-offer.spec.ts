// "Make an offer" on a trade post opens the trade offer builder with the
// poster as the partner (#2022), from the board and from the post's own page.
// Posts that take no offer say why, and signing in comes back to the post.
// Nothing here presses "Send trade offer".
import { expect, test } from "@playwright/test";

import { BASE_URL } from "../env";
import { DESKTOP, PHONE, shoot } from "../new-marks/kit";
import { SLOW } from "../social-proof/kit";
import { enter } from "./kit";

interface Post {
	code: string;
	id: string;
	user: { name: string };
}

for (const [width, size] of [
	["desktop", DESKTOP],
	["phone", PHONE],
] as const) {
	test(`a trade post opens an offer to its poster, ${width} (#2022)`, async ({
		browser,
	}) => {
		test.setTimeout(300_000);
		const poster = await enter(browser, "user");
		const made = await poster.api.send<Post>("POST", "/api/market/posts", {
			hasCredits: 0.5,
			notes: "Fifty cents for an offer",
			shareToFeed: false,
			wants: [{ kind: "offers" }],
		});
		expect(made.status).toBe(201);
		const post = made.body;
		const { name } = post.user;
		const offerPath = `/trading/new?post=${post.id}`;

		const { page } = await enter(browser, "user2");
		await page.setViewportSize(size);
		const take = (step: string) =>
			shoot(page, `2022-${step}`, [size], { suite: "design-proof" });
		const expectBuilder = async () => {
			await expect(page).toHaveURL((url) => url.href.endsWith(offerPath), SLOW);
			await expect(
				page.getByRole("heading", { level: 1, name: `Offer to ${name}` })
			).toBeVisible(SLOW);
			await expect(
				page.getByRole("button", { name: "Send trade offer" }).first()
			).toBeVisible(SLOW);
		};

		// From the board: the newest post stands first.
		await page.goto("/outpost?kind=titan");
		const fromBoard = page.locator(`a[href="${offerPath}"]`);
		await expect(fromBoard).toBeVisible(SLOW);
		await fromBoard.scrollIntoViewIfNeeded();
		await take("board");
		await fromBoard.click();
		await expectBuilder();
		await take("builder");

		// From the post's own page.
		await page.goto(`/market/posts/${post.code}`);
		const fromPost = page.getByRole("link", {
			exact: true,
			name: "Make an offer",
		});
		await expect(fromPost).toBeVisible(SLOW);
		await take("post");
		await fromPost.click();
		await expectBuilder();

		// Signed out: the way back after Steam is this same post.
		const guest = await browser.newContext({
			baseURL: BASE_URL,
			viewport: size,
		});
		const signedOut = await guest.newPage();
		await signedOut.goto(offerPath);
		await expect(
			signedOut.getByText("Sign in to send a trade offer")
		).toBeVisible(SLOW);
		const signIn = signedOut
			.getByRole("main")
			.getByRole("link", { name: "Sign in with Steam" });
		const back = decodeURIComponent((await signIn.getAttribute("href")) ?? "");
		expect(back).toContain(offerPath);
		await guest.close();

		// The poster's own post, a post that is closed, and no post at all.
		const own = poster.page;
		await own.goto(offerPath);
		await expect(own.getByText("This is your own post")).toBeVisible(SLOW);
		const closed = await poster.api.send(
			"POST",
			`/api/market/posts/${post.id}/close`
		);
		expect(closed.status).toBe(200);
		await page.goto(offerPath);
		await expect(page.getByText("This trade post is closed")).toBeVisible(SLOW);
		await take("closed");
		await page.goto("/trading/new?post=gone");
		await expect(page.getByText("This trade post does not exist")).toBeVisible(
			SLOW
		);
		await page.goto("/trading/new");
		await expect(
			page.getByRole("link", { name: "Find a trade on the Outpost" })
		).toBeVisible(SLOW);
		await take("empty");
	});
}
