// Titan+ for TF2 keys: from /plus through the exchange to a trade order, and
// cancelled again, on the seeded demo data.
import { expect, test } from "@playwright/test";

import { clickUntil, me, openSession } from "./helpers";

test("Titan+ keys: create a key payment order and cancel it", async ({
	browser,
}) => {
	const { api, page } = await openSession(browser, "user");
	const current = await api.get<{ order: { id: string } | null }>(
		"/api/tradebot/orders/current"
	);
	test.skip(
		current.status === 503,
		"trade bot disabled (TRADEBOT_ENABLED=false)"
	);
	if (current.body.order) {
		await api.send(
			"POST",
			`/api/tradebot/orders/${current.body.order.id}/cancel`
		);
	}
	// Orders paid by Steam trade need the player's own trade URL (#1738).
	const { steamId } = (await me(api)).profile;
	const partner = BigInt(steamId) - BigInt("76561197960265728");
	const saved = await api.send("PATCH", "/api/core/settings/privacy", {
		tradeUrl: `https://steamcommunity.com/tradeoffer/new/?partner=${partner}&token=e2eDemo1`,
	});
	expect(saved.status).toBe(200);
	await page.goto("/plus");
	await clickUntil(
		page.getByRole("tab", { name: "Keys" }),
		page.getByText("Pay with TF2 keys")
	);
	// The exchange makes the order, with Titan+ already picked.
	await page
		.locator('a[href="/bank/exchange?pay=keys&get=plus"]')
		.filter({ visible: true })
		.first()
		.click();
	await page.waitForURL(/\/bank\/exchange\?/);
	const start = page.getByRole("button", { name: "Start trade" });
	await expect(start).toBeEnabled({ timeout: 20_000 });
	const created = page.waitForResponse(
		(r) =>
			r.url().endsWith("/api/tradebot/orders") &&
			r.request().method() === "POST"
	);
	await start.click();
	expect([200, 201]).toContain((await created).status());
	// Order code (TITAN-XXXX-XXXX) to paste into the trade offer message.
	await expect(
		page.getByText(/TITAN-[A-Z0-9]{4}-[A-Z0-9]{4}/).first()
	).toBeVisible();
	await expect(page.getByText("Open Steam trade offer")).toBeVisible();
	await page.getByRole("button", { name: "Cancel order" }).click();
	await page
		.getByRole("alertdialog")
		.getByRole("button", { name: "Cancel order" })
		.click();
	await expect(start).toBeVisible();
});
