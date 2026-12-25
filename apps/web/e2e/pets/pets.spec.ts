// Pets from the egg to a sale (#1608): two staff members buy, hatch, feed,
// wear, name, trade and sell one, and a player sees nothing of it while
// PETS_PUBLIC is off. Every step that costs something is clicked twice and
// sent again, and must count once. It switches staff two-step sign-in on for
// the whole site, so it runs alone (playwright.config.ts):
//   E2E_PETS=1 bun run test:e2e -- --project pets
import { randomUUID } from "node:crypto";
import type { EggsJobStart } from "@hype/contracts/bulk-jobs";
import { PETS_PUBLIC } from "@hype/contracts/pets";
import type { OwnPet, PetLooksResponse } from "@hype/contracts/pets/api";
import { expect, type Locator, type Page, test } from "@playwright/test";

import { ROLE_USERS } from "../env";
import {
	clearRewards,
	clickUntil,
	me,
	openSession,
	runId,
	type Session,
} from "../flows/helpers";
import { DESKTOP, shoot as shootHome } from "../new-marks/kit";
import { expectState, signIn, twoStepScript } from "../two-step/kit";
import {
	clickTwice,
	connectApp,
	eggCount,
	foodCount,
	giveEggs,
	giveMoney,
	makeHungry,
	makePetItems,
	named,
	openItem,
	petOf,
	petSlot,
	petsOf,
	refusal,
	searchShop,
	sendAgain,
	shoot,
	skipHatching,
	workJobs,
} from "./kit";

const EGG = { expectedPrice: 9999, itemId: "14200" };
const BREAD = { expectedPrice: 80, itemId: "14202" };
const BUY = "/api/commerce/shop/buy";
const HATCH_JOBS = /\/api\/pets\/hatch\/jobs$/;
const HATCHED = /^(?:Hatching your egg|You hatched an? )/;
const HATCHED_ALL = /^(?:Hatching|Hatched) 12 eggs$/;
const PET_NAME = `Pip ${runId()}`;

test.describe.configure({ mode: "serial" });
test.setTimeout(240_000);

let staff: Session;
let friend: Session;
let player: Session;
let pet: OwnPet;

const credits = async (who: Session) => (await me(who.api)).balances.credits;
const button = (within: Locator | Page, name: string) =>
	within.getByRole("button", { exact: true, name });

test.beforeAll(async ({ browser }) => {
	makePetItems(ROLE_USERS.mod);
	for (const key of [ROLE_USERS.mod, ROLE_USERS.modNew, ROLE_USERS.user]) {
		giveMoney(key);
	}
	staff = await openSession(browser, "mod");
	friend = await openSession(browser, "modNew");
	player = await openSession(browser, "user");
	twoStepScript("--on");
	// Setting up two-step sign-in asks for a sign-in of just now.
	await signIn(staff.context, ROLE_USERS.mod);
	await signIn(friend.context, ROLE_USERS.modNew);
	await expectState(staff.page, "setup");
	await expectState(friend.page, "setup");
});

test.afterAll(async () => {
	twoStepScript("--off");
	for (const who of [staff, friend, player]) {
		await who?.context.close();
	}
});

test("nobody without staff rights sees pets while they are off", async () => {
	test.skip(PETS_PUBLIC, "pets are public");
	// Staff whose two-step sign-in is not done count as players.
	for (const who of [player, staff]) {
		expect(await petSlot(who.api)).toBeUndefined();
		const before = await credits(who);
		for (const item of [EGG, BREAD]) {
			const refused = await who.api.send("POST", BUY, item);
			expect(refusal(refused)).toBe("NOT_PURCHASABLE");
		}
		expect(await credits(who)).toBe(before);
		expect(await eggCount(who.api)).toBe(0);
		const found = await who.api.get<{ items: { name: string }[] }>(
			"/api/commerce/shop/items?search=Pet%20Egg"
		);
		expect(found.body.items.map(({ name }) => name)).not.toContain("Pet Egg");
	}

	const { api, page } = player;
	await clearRewards(api);
	await searchShop(page, "Pet Egg");
	await expect(page.getByRole("button", { name: /Pet Egg/ })).toHaveCount(0);
	await shoot(page, "01-player-shop-no-pets");
	await page.goto("/loadout");
	await expect(page.getByRole("heading", { name: "Preset A" })).toBeVisible();
	const slots = page.getByRole("button", { name: /\(empty\)$/ });
	await expect(slots.first()).toBeVisible();
	const petSlots = page.getByRole("button", { name: /^Pet(?::| \()/ });
	await expect(petSlots).toHaveCount(0);

	// Not even with an egg that staff gave.
	giveEggs(ROLE_USERS.user, 1);
	const [egg] = (await petsOf(api)).eggs;
	await openItem(player, egg?.id ?? "");
	const dialog = page.getByRole("dialog");
	await expect(dialog.getByText("Pet Egg").first()).toBeVisible();
	await expect(button(dialog, "See odds and hatch")).toHaveCount(0);
	await shoot(page, "02-player-given-egg");
});

test("staff with two-step sign-in done have the Pet slot", async () => {
	for (const who of [staff, friend]) {
		await connectApp(who.page);
		expect(await petSlot(who.api)).toMatchObject({ item: null });
	}
});

test("one purchase sent four times at once is charged once", async () => {
	const { api } = staff;
	const before = await credits(staff);
	const idempotencyKey = randomUUID();
	const answers = await Promise.all(
		[1, 2, 3, 4].map(() => api.send("POST", BUY, EGG, { idempotencyKey }))
	);
	const statuses = answers.map(({ status }) => status);
	expect(statuses).toContain(200);
	for (const status of statuses) {
		expect([200, 409]).toContain(status);
	}
	const again = await api.send("POST", BUY, EGG, { idempotencyKey });
	expect(again.status).toBe(200);
	expect(again.headers["idempotent-replayed"]).toBe("true");
	expect(await eggCount(api)).toBe(1);
	expect(await credits(staff)).toBe(before - EGG.expectedPrice);

	// A second egg, to see that hatching takes one only, and some food.
	const second = await api.send("POST", BUY, EGG);
	expect(second.status).toBe(200);
	const food = await api.send("POST", BUY, { ...BREAD, amount: 4 });
	expect(food.status).toBe(200);
	expect(await eggCount(api)).toBe(2);
	expect(await foodCount(api, "bread")).toBe(4);
	expect(await credits(staff)).toBe(
		before - 2 * EGG.expectedPrice - 4 * BREAD.expectedPrice
	);
});

test("an egg hatches one pet, clicked twice and sent again", async () => {
	const { api, page } = staff;
	const before = await petsOf(api);
	const eggId = before.eggs[0]?.id ?? "";
	await openItem(staff, eggId);
	const odds = page.getByRole("dialog", { name: "Hatch a pet" });
	await clickUntil(button(page, "See odds and hatch"), odds);
	await expect(button(odds, "Hatch")).toBeEnabled();
	await shoot(page, "03-egg-odds");
	const hatch = await clickTwice(page, button(odds, "Hatch"), HATCH_JOBS);
	const { job, results } = hatch.body as EggsJobStart;
	expect(results).toHaveLength(1);
	pet = results?.[0]?.pet as OwnPet;
	const result = page.getByRole("dialog", { name: HATCHED });
	await expect(result).toContainText("It is in your inventory.");
	await skipHatching(result);
	await expect(button(result, "Put on")).toBeVisible();
	await expect(
		result.getByRole("link", { name: "Show in inventory" })
	).toHaveAttribute("href", `/inventory?item=${pet.item.itemId}`);
	await shoot(page, "04-hatched");
	await button(result, "Done").click();
	await expect(result).toBeHidden();

	const again = await sendAgain(api, hatch);
	expect(again.status).toBe(200);
	expect((again.body as unknown as EggsJobStart).job.id).toBe(job.id);
	// The used egg, as another attempt.
	const used = await api.send("POST", "/api/pets/hatch", { eggId });
	expect(used.status).toBe(404);
	expect((await petsOf(api)).total).toBe(before.total + 1);
	expect(await eggCount(api)).toBe(1);
});

test("one meal is eaten once, clicked twice and sent again", async () => {
	const { api, page } = staff;
	const path = `/api/pets/${pet.id}/feed`;
	// A pet from an egg is full: it refuses, and the food is kept.
	const refused = await api.send("POST", path, { food: "bread" });
	expect(refusal(refused)).toBe("PET_FULL");
	expect(await foodCount(api, "bread")).toBe(4);

	makeHungry(ROLE_USERS.mod, pet.id);
	const fill = pet.favouriteFood === "bread" ? 30 : 20;
	await openItem(staff, pet.id);
	const feed = button(page, "Feed Bread");
	await expect(feed).toBeEnabled();
	await shoot(page, "05-hungry-pet", feed);
	const meal = await clickTwice(page, feed, /\/api\/pets\/[a-f0-9]+\/feed$/);
	await expect(page.getByText("You have 3, fills")).toBeVisible();
	expect((await sendAgain(api, meal)).body).toEqual(meal.body);
	expect(await foodCount(api, "bread")).toBe(3);
	expect((await petOf(api, pet.id)).food).toBe(10 + fill);

	const idempotencyKey = randomUUID();
	await Promise.all(
		[1, 2, 3].map(() =>
			api.send("POST", path, { food: "bread" }, { idempotencyKey })
		)
	);
	expect(await foodCount(api, "bread")).toBe(2);
	expect((await petOf(api, pet.id)).food).toBe(10 + 2 * fill);
});

test("a pet is put on, named and taken off", async () => {
	const { api, page } = staff;
	await openItem(staff, pet.id);
	await button(page, "Put on").click();
	await expect(button(page, "Take off")).toBeVisible();
	expect(await petSlot(api)).toMatchObject({
		item: { itemId: pet.item.itemId },
	});
	expect((await petsOf(api)).worn?.id).toBe(pet.id);

	await button(page, "Give a name").click();
	const naming = page.getByRole("dialog", { name: /^Name your / });
	await naming.getByLabel("Name").fill(PET_NAME);
	await shoot(page, "06-name-a-pet");
	await button(naming, "Save name").click();
	await expect(naming).toBeHidden();
	await expect(button(page, "Change name")).toBeVisible();
	expect((await petOf(api, pet.id)).name).toBe(PET_NAME);
	await shoot(page, "07-worn-pet", button(page, "Take off"));

	// The home page feeds the pet that is worn (#2049).
	makeHungry(ROLE_USERS.mod, pet.id);
	const meals = async () =>
		(await petsOf(api)).foods.reduce((sum, { count }) => sum + count, 0);
	const before = await meals();
	await clearRewards(api);
	await page.goto("/");
	const quick = page
		.locator("section")
		.filter({ has: page.getByRole("heading", { name: "Quick access" }) });
	await expect(quick.getByText("10% full")).toBeVisible();
	await expect(quick.getByText(PET_NAME)).toBeVisible();
	const feed = quick.getByRole("button", { name: /^Feed / });
	await shootHome(page, "07c-home-hungry-pet", [DESKTOP], {
		at: quick,
		suite: "pets",
	});
	await clickTwice(page, feed, /\/api\/pets\/[a-f0-9]+\/feed$/);
	await expect(quick.getByText("10% full")).toBeHidden();
	expect(await meals()).toBe(before - 1);
	const { food } = await petOf(api, pet.id);
	await expect(
		quick.getByText(food === 100 ? "Your pet is full." : `${food}% full`)
	).toBeVisible();
	await shootHome(page, "07d-home-fed-pet", [DESKTOP], {
		at: quick,
		suite: "pets",
	});
	await openItem(staff, pet.id);

	await button(page, "Change look").click();
	const looks = page.getByRole("dialog", {
		name: "Change the look of your pet",
	});
	const scout = button(looks, "Scout");
	const look = await clickTwice(page, scout, /\/api\/pets\/look$/);
	await expect(scout).toHaveAttribute("aria-pressed", "true");
	await shoot(page, "07b-pet-look");
	expect((await sendAgain(api, look)).body).toEqual(look.body);
	const saved = await api.get<PetLooksResponse>("/api/pets/look");
	expect(saved.body.look).toBe(46);
	await button(looks, "Its own look").click();
	await expect(button(looks, "Its own look")).toHaveAttribute(
		"aria-pressed",
		"true"
	);
	await page.keyboard.press("Escape");
	await expect(looks).toBeHidden();

	await page.goto("/loadout");
	const slot = page.getByRole("button", { name: /^Pet: / });
	await expect(slot).toBeVisible();
	await shoot(page, "08-loadout", slot);

	await openItem(staff, pet.id);
	await button(page, "Take off").click();
	await expect(button(page, "Put on")).toBeVisible();
	expect(await petSlot(api)).toMatchObject({ item: null });
	expect((await petsOf(api)).worn).toBeNull();
});

test("a traded pet has one owner and keeps its name", async () => {
	const url = await friend.api.get<{ partner: string; secret: string }>(
		"/api/market/trades/url"
	);
	const fed = await petOf(staff.api, pet.id);
	const sent = await staff.api.send<{ id: string }>(
		"POST",
		"/api/market/trades",
		{ ...url.body, myItems: [pet.id] }
	);
	expect(sent.status).toBe(201);

	const { api, page } = friend;
	await clearRewards(api);
	await page.goto("/trading");
	const card = page.locator(`#trade-${sent.body.id}`);
	await expect(card).toBeVisible();
	await shoot(page, "09-trade-offer", card);
	const confirm = page.getByRole("alertdialog");
	await clickUntil(button(card, "Accept"), confirm);
	const accepted = await clickTwice(
		page,
		button(confirm, "Accept trade"),
		/\/api\/market\/trades\/[a-f0-9]+\/accept$/
	);
	expect((await sendAgain(api, accepted)).body).toEqual(accepted.body);

	expect(await named(staff.api, PET_NAME)).toEqual([]);
	const got = await named(api, PET_NAME);
	expect(got).toHaveLength(1);
	expect(got[0]).toMatchObject({
		food: fed.food,
		rarity: fed.rarity,
		species: fed.species,
		xp: fed.xp,
	});
});

test("a pet on the market is sold and paid for once", async () => {
	const [mine] = await named(friend.api, PET_NAME);
	const listed = await friend.api.send("POST", "/api/market/listings", {
		inventoryItemId: mine?.id,
		price: "0.75",
	});
	expect(listed.status).toBe(201);

	const { api, page } = staff;
	const before = await credits(staff);
	const sellerBefore = await credits(friend);
	await clearRewards(api);
	await page.goto(`/market/${pet.item.itemId}`);
	const buy = page
		.getByRole("button", { name: /Buy \(\s*\$0\.75 credits/ })
		.first();
	await expect(buy).toBeVisible();
	await shoot(page, "10-market", buy);
	const confirm = page.getByRole("alertdialog");
	await clickUntil(buy, confirm);
	await expect(confirm).toContainText("$0.75 credits");
	await shoot(page, "11-market-confirm");
	const bought = await clickTwice(
		page,
		button(confirm, "Buy"),
		/\/api\/market\/listings\/[a-f0-9]+\/buy$/
	);
	expect(await credits(staff)).toBe(before - 75);
	const paid = (await credits(friend)) - sellerBefore;
	expect(paid).toBeGreaterThan(0);
	expect(paid).toBeLessThanOrEqual(75);

	expect((await sendAgain(api, bought)).body).toEqual(bought.body);
	// A new attempt by the buyer shows the same purchase and charges nothing;
	// for anyone else the listing is gone.
	const buyPath = new URL(bought.request.url()).pathname;
	const late = await api.send("POST", buyPath);
	expect(late.status).toBe(200);
	expect(late.body).toEqual(bought.body);
	const playerBefore = await credits(player);
	expect((await player.api.send("POST", buyPath)).status).toBe(409);
	expect(await credits(player)).toBe(playerBefore);
	expect(await credits(staff)).toBe(before - 75);
	expect(await credits(friend)).toBe(sellerBefore + paid);
	expect(await named(api, PET_NAME)).toHaveLength(1);
	expect(await named(friend.api, PET_NAME)).toEqual([]);
});

test("a player buys an egg in the shop and hatches it", async () => {
	test.skip(!PETS_PUBLIC, "pets are not public yet");
	const { api, page } = player;
	expect(await petSlot(api)).toMatchObject({ item: null });
	const before = await credits(player);
	await clearRewards(api);
	await searchShop(page, "Pet Egg");
	const dialog = page.getByRole("dialog");
	await clickUntil(
		page.getByRole("button", { name: /Pet Egg/ }).first(),
		dialog
	);
	await shoot(page, "12-player-shop-egg");
	await clickTwice(
		page,
		dialog.getByRole("button", { name: /Buy now/ }),
		/\/api\/commerce\/shop\/buy$/
	);
	await expect(page.getByRole("dialog", { name: "Bought" })).toBeVisible();
	expect(await credits(player)).toBe(before - EGG.expectedPrice);
	expect(await eggCount(api)).toBe(1);

	await openItem(player, (await petsOf(api)).eggs[0]?.id ?? "");
	const odds = page.getByRole("dialog", { name: "Hatch a pet" });
	await clickUntil(button(page, "See odds and hatch"), odds);
	await clickTwice(page, button(odds, "Hatch"), HATCH_JOBS);
	const result = page.getByRole("dialog", { name: HATCHED });
	await skipHatching(result);
	await shoot(page, "13-player-hatched");
	expect(await eggCount(api)).toBe(0);
	expect((await petsOf(api)).total).toBe(1);
});

test("a dozen eggs hatch in one go, with the page left", async () => {
	test.skip(!PETS_PUBLIC, "pets are not public yet");
	const { api, page } = player;
	giveEggs(ROLE_USERS.user, 12);
	const before = (await petsOf(api)).total;
	await clearRewards(api);
	await page.goto("/inventory/me?category=Pet%20Egg");
	const odds = page.getByRole("dialog", { name: "Hatch a pet" });
	await clickUntil(button(page, "See odds and hatch"), odds);
	await button(odds, "All 12").click();
	await shoot(page, "14-hatch-many");
	await clickTwice(page, button(odds, "Hatch"), HATCH_JOBS);

	// Another page: the job goes on, and its result waits there.
	await page.goto("/shop");
	workJobs(ROLE_USERS.user);
	const see = page.getByRole("button", { name: /^See result/ });
	await expect(see).toBeVisible({ timeout: 60_000 });
	expect(await eggCount(api)).toBe(0);
	expect((await petsOf(api)).total).toBe(before + 12);
	await see.click();
	const result = page.getByRole("dialog", { name: HATCHED_ALL });
	await skipHatching(result);
	await expect(result).toContainText("Rarest of them all");
	await shoot(page, "15-hatched-many");
	// Each pet opens its own window.
	await result
		.locator('[data-long-list="tiles"]')
		.getByRole("button")
		.first()
		.click();
	await expect(page.getByText("Personality")).toBeVisible();
	await shoot(page, "16-pet-of-a-batch");
});
