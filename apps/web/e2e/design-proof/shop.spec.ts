// The shop: items sold until a set moment have a shelf and a page of their own,
// and leave the total once their time is up (#312); a voucher takes its share
// off one cart (#202).
import { expect, test } from "@playwright/test";

import { ROLE_USERS } from "../env";
import { type Api, me, runId } from "../flows/helpers";
import { SLOW, write } from "../social-proof/kit";
import { inDatabase, signIn } from "../two-step/kit";
import { dialogWith, enter, shoot } from "./kit";

// In order: both walks shop from the same shelves.
test.describe.configure({ mode: "default" });

const DAY = 86_400_000;
const CART = "/api/commerce/cart";
const SHELF = 5;

interface ShopItem {
	id: string;
	name: string;
	salePrice: number;
}
interface Cart {
	lines: { item: ShopItem }[];
	total: number;
}

const SELL_UNTIL = `
	const { ObjectId } = db.mongoose.Types;
	for (const id of process.env.ITEMS.split(",")) {
		await db.StoreItemModel.collection.updateOne(
			{ _id: new ObjectId(id) },
			{ $set: { saleEndsAt: Number(process.env.UNTIL) } }
		);
	}
`;
const sellUntil = (ids: readonly string[], until: number) =>
	inDatabase("set the end of a sale", SELL_UNTIL, {
		ITEMS: ids.join(","),
		KEY: ROLE_USERS.user2,
		UNTIL: String(until),
	});

const shopItems = async (api: Api) =>
	(
		await api.get<{ items: ShopItem[] }>("/api/commerce/shop/items")
	).body.items.filter(({ salePrice }) => salePrice > 0);

async function emptyCart(api: Api): Promise<void> {
	const { body } = await api.get<Cart>(CART);
	for (const { item } of body.lines) {
		await write(api, "DELETE", `${CART}/items/${item.id}`);
	}
}

test("seasonal items have a shelf, a page and an end", async ({ browser }) => {
	test.setTimeout(240_000);
	const { api, context, page } = await enter(browser, "user2");
	const items = (await shopItems(api)).slice(0, SHELF);
	expect(items).toHaveLength(SHELF);
	const ids = items.map(({ id }) => id);
	sellUntil(ids, Date.now() + 2 * DAY + 4 * 3_600_000);

	// The lists everybody shares are kept for a moment.
	const shelf = page.locator('section[aria-labelledby="shop-seasonal"]');
	await expect(async () => {
		await page.goto("/shop");
		await expect(shelf).toBeVisible({ timeout: 5000 });
	}).toPass({ timeout: 120_000 });
	await expect(shelf.getByText("Ends in").first()).toBeVisible();
	await shoot(page, "312-shop-shelf", shelf);
	await shelf.getByRole("link", { name: "See all" }).click();
	await expect(page).toHaveURL(/\/shop\/seasonal$/, SLOW);
	await expect(
		page.getByRole("heading", { level: 1, name: "Seasonal" })
	).toBeVisible(SLOW);
	await expect(page.getByText("Ends in").first()).toBeVisible();
	await shoot(page, "312-seasonal-page");

	// One of them ends while it is in the cart: said, and not charged.
	await emptyCart(api);
	const [ended] = ids as [string];
	await write(api, "POST", `${CART}/items`, { itemId: ended });
	expect((await api.get<Cart>(CART)).body.total).toBeGreaterThan(0);
	sellUntil([ended], Date.now() - 1000);
	expect((await api.get<Cart>(CART)).body.total).toBe(0);
	await page.goto("/cart");
	const notice = page.getByRole("heading", { name: "Not on sale right now" });
	await expect(notice).toBeVisible(SLOW);
	await shoot(page, "312-cart-ended", notice);
	const again = await api.send("POST", `${CART}/items`, { itemId: ended });
	expect(again.status).toBe(409);
	await context.close();
});

test("root makes a voucher, and a player pays less with it, once", async ({
	browser,
}) => {
	test.setTimeout(240_000);
	const run = runId();
	const name = `Winter thanks ${run}`;
	const code = `WINTER-${run}`.toUpperCase();
	const root = await enter(browser, "admin");
	await signIn(root.context, "root");
	const staff = root.page;
	await staff.goto("/admin/commerce");
	const form = staff
		.locator("form")
		.filter({ hasText: "Name (players see it)" });
	await expect(form).toBeVisible(SLOW);
	await expect(async () => {
		await form.getByRole("radio", { exact: true, name: "20%" }).click();
		await expect(
			form.getByRole("radio", { exact: true, name: "20%" })
		).toBeChecked({ timeout: 1000 });
	}).toPass(SLOW);
	await form.getByLabel("Name (players see it)").fill(name);
	await form.getByLabel("Code (each player can use it once)").fill(code);
	await shoot(staff, "202-root-form", form);
	await form.getByRole("button", { exact: true, name: "Add voucher" }).click();
	await dialogWith(staff, "Add this voucher?")
		.getByRole("button", { exact: true, name: "Add voucher" })
		.click();
	await expect(staff.getByText(`Voucher ${name} added`)).toBeVisible();

	const { api, context, page } = await enter(browser, "user");
	await emptyCart(api);
	const item = (await shopItems(api)).at(-1) as ShopItem;
	await write(api, "POST", `${CART}/items`, { itemId: item.id });
	const full = (await api.get<Cart>(CART)).body.total;
	await page.goto("/cart");
	const field = page.getByLabel("Voucher code (optional)");
	await expect(field).toBeVisible(SLOW);
	await expect(async () => {
		await field.fill(code);
		await page.getByRole("button", { exact: true, name: "Apply" }).click();
		await expect(page.getByText(`${name} is in your cart`)).toBeVisible({
			timeout: 5000,
		});
	}).toPass(SLOW);
	const less = (await api.get<Cart>(CART)).body.total;
	expect(Math.abs(less - full * 0.8)).toBeLessThanOrEqual(1);
	await shoot(
		page,
		"202-cart",
		page.getByRole("button", { name: `Remove ${name}` })
	);
	const before = (await me(api)).balances.credits;
	await page.getByRole("button", { name: /^Checkout \(/ }).click();
	await expect(page.getByText("Thank you for your purchase")).toBeVisible(SLOW);
	expect((await me(api)).balances.credits).toBe(before - less);

	// A code counts once for each player.
	await write(api, "POST", `${CART}/items`, { itemId: item.id });
	const second = await api.send("PUT", `${CART}/voucher`, { code });
	expect(second.status).toBe(409);

	await staff.reload();
	const row = staff.getByRole("row").filter({ hasText: name });
	await expect(row).toContainText("Live", SLOW);
	await shoot(staff, "202-staff-list", row);
	await context.close();
	await root.context.close();
});
