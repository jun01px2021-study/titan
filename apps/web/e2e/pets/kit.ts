// What the pets walk (./pets.spec.ts, #1608) needs besides a browser: the egg
// and the food as items, money, a hungry pet, a staff account with two-step
// sign-in done, and short questions to the API.
import { PET_SLOT_ID } from "@hype/contracts/pets";
import type { OwnPet, PetsResponse } from "@hype/contracts/pets/api";
import { expect, type Locator, type Page } from "@playwright/test";

import {
	type Api,
	type ApiResult,
	clearRewards,
	clickUntil,
	type Session,
} from "../flows/helpers";
import {
	AuthenticatorApp,
	expectState,
	inDatabase,
	shoot as shootInto,
} from "../two-step/kit";

/** The egg and the foods as the shop job writes them; on sale when public. */
const PET_ITEMS = `
	const pets = await import("./src/services/inventory/pet-items");
	await (pets.releasePetItems ?? pets.ensurePetItems)();
`;
const MONEY = `
	const { credit } = await import("@hype/db/lib/wallet");
	await credit(user._id, "credits", 100_000, {
		reason: "seed.demo",
		ref: { type: "Seed" },
	});
`;
const GIVE_EGGS = `
	const { grantItems } = await import("./src/services/inventory/items");
	const egg = await db.StoreItemModel.findOne({ legacyId: 14200 });
	await grantItems(
		{ steamId: user.steamId, userId: String(user._id) },
		String(egg._id),
		Number(process.env.EGGS),
		undefined,
		{ cause: { origin: "unknown" } }
	);
`;
/** What the server's own job runner does, once: it is off in the tests. */
const WORK_JOBS = `
	const { runBulkJobs } = await import("./src/services/bulk-jobs/worker");
	await runBulkJobs();
`;
/** A new pet is full: this one has played for a while. */
const HUNGRY = `
	const { matchedCount } = await db.InventoryItemModel.updateOne(
		{ _id: process.env.PET, userId: user._id },
		{ $set: { "pet.food": 10 } }
	);
	if (matchedCount !== 1) {
		throw new Error("no such pet");
	}
`;

export const makePetItems = (key: string) =>
	inDatabase("make the pet items", PET_ITEMS, { KEY: key });
export const giveMoney = (key: string) =>
	inDatabase("give credits", MONEY, { KEY: key });
export const giveEggs = (key: string, count: number) =>
	inDatabase("give eggs", GIVE_EGGS, { EGGS: String(count), KEY: key });
export const workJobs = (key: string) =>
	inDatabase("run the bulk jobs", WORK_JOBS, { KEY: key });
export const makeHungry = (key: string, pet: string) =>
	inDatabase("make a pet hungry", HUNGRY, { KEY: key, PET: pet });

/** The page now, light and dark, on a desktop and on a phone. */
export const shoot = (page: Page, name: string, show?: Locator) =>
	shootInto(page, name, { folder: "pets", show });

/** Why the API said no; undefined when it did not. */
export const refusal = (res: ApiResult<unknown>): string | undefined =>
	(res.body as { error?: { code: string } } | null)?.error?.code;

export async function petsOf(api: Api): Promise<PetsResponse> {
	const res = await api.get<PetsResponse>("/api/pets?page=1");
	expect(res.status).toBe(200);
	return res.body;
}

export const eggCount = async (api: Api): Promise<number> =>
	(await petsOf(api)).eggs.reduce((sum, egg) => sum + egg.count, 0);

export const foodCount = async (api: Api, key: string): Promise<number> =>
	(await petsOf(api)).foods.find((food) => food.key === key)?.count ?? 0;

export async function petOf(api: Api, id: string): Promise<OwnPet> {
	const pet = (await petsOf(api)).pets.find((one) => one.id === id);
	if (!pet) {
		throw new Error(`no pet ${id}`);
	}
	return pet;
}

export const named = async (api: Api, name: string): Promise<OwnPet[]> =>
	(await petsOf(api)).pets.filter((pet) => pet.name === name);

interface Slot {
	item: { itemId: string } | null;
	slot: number;
}

/** The Pet slot of the loadout in use; undefined when it is not there. */
export async function petSlot(api: Api): Promise<Slot | undefined> {
	const { body } = await api.get<{
		activePreset: number;
		presets: { preset: number; slots: Slot[] }[];
	}>("/api/inventory/loadout");
	return body.presets
		.find(({ preset }) => preset === body.activePreset)
		?.slots.find(({ slot }) => slot === PET_SLOT_ID);
}

/** Searches the shop: again while the page has only just loaded and is deaf. */
export async function searchShop(page: Page, name: string) {
	await page.goto("/shop");
	const box = page.getByRole("searchbox", { name: "Search items" }).first();
	await expect(async () => {
		await box.fill("");
		await box.fill(name);
		await expect
			.poll(() => new URL(page.url()).searchParams.get("q"), {
				timeout: 3000,
			})
			.toBe(name);
	}).toPass({ timeout: 30_000 });
}

/** Opens the window of one of the player's own items. */
export async function openItem({ api, page }: Session, id: string) {
	await clearRewards(api);
	await page.goto(`/inventory/me?inspect=${id}`);
	await expect(page.getByRole("dialog").first()).toBeVisible();
}

/**
 * Clicks twice at once and gives the first request sent to `path` and what it
 * was answered.
 */
export async function clickTwice(page: Page, button: Locator, path: RegExp) {
	const sent = page.waitForRequest(
		(req) => path.test(req.url()) && req.method() !== "GET"
	);
	await expect(button).toBeEnabled();
	await button.dblclick();
	const request = await sent;
	const response = await request.response();
	expect(response?.status()).toBe(200);
	return { body: await response?.json(), request };
}

/** Ends the hatching animation (#1997), when it plays. */
export async function skipHatching(result: Locator) {
	const skip = result.getByRole("button", { exact: true, name: "Skip" });
	const done = result.getByRole("button", { exact: true, name: "Done" });
	await expect(skip.or(done)).toBeVisible();
	if (await skip.isVisible()) {
		// It may just have ended by itself.
		await skip.click({ timeout: 5000 }).catch(() => undefined);
	}
	await expect(done).toBeVisible();
}

/** Sends a request of the page again, as after a lost answer. */
export function sendAgain(
	api: Api,
	{ request }: Awaited<ReturnType<typeof clickTwice>>
) {
	const key = request.headers()["idempotency-key"];
	expect(key).toBeTruthy();
	return api.send(
		request.method() as "POST" | "PUT",
		new URL(request.url()).pathname,
		request.postDataJSON() ?? undefined,
		{ idempotencyKey: key }
	);
}

/** Staff two-step sign-in, set up with an authenticator app. */
export async function connectApp(page: Page) {
	await page.goto("/two-step?next=/admin");
	const started = page.waitForResponse((res) =>
		res.url().endsWith("/two-step/app/start")
	);
	const code = page.getByLabel("6-digit code for titan.tf");
	await clickUntil(
		page.getByRole("button", { name: "Use an authenticator app" }),
		code
	);
	const { key } = (await (await started).json()) as { key: string };
	await code.fill(await new AuthenticatorApp(key).code());
	await page.getByRole("checkbox", { name: "I saved these codes" }).click();
	await page.getByRole("button", { exact: true, name: "Continue" }).click();
	await expectState(page, "ok");
}
