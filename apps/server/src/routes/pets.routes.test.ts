// /api/pets through the real app (#1608): hatching asks for the 18+ answer and
// gives one pet per Idempotency-Key, the odds are public, feeding and naming
// work for the owner only, and the public view keeps what is the owner's.
//
// Run: bun test src/routes/pets.routes.test.ts
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { PET_EGG_ITEM_TYPE, PET_FOOD_ITEM_TYPE } from "@hype/contracts/pets";
import type {
	FeedPetResponse,
	HatchPetResponse,
	PetOddsResponse,
	PetsResponse,
	PublicPetResponse,
	RenamePetResponse,
} from "@hype/contracts/pets/api";
import { petFoodFunction } from "@hype/contracts/pets/care";

import { setAgeChecksForTests } from "../lib/age-checks";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";

const { InventoryItemModel, mongoose, ProfileModel, UserModel } = await import(
	"@hype/db"
);
const { routeHarness } = await import("../testing/route-harness");
const { grantItems } = await import("../services/inventory/items");
const { makeStoreItem } = await import(
	"../services/inventory/history-test-helpers"
);
const { givePet } = await import("../services/inventory/pets/testing");
const { TEST_CAUSE } = await import("../services/inventory/testing");
const { app, get, makeUser, origin } = await routeHarness();

type User = Awaited<ReturnType<typeof makeUser>>;

let owner: User;
let other: User;
let keys = 0;

const asPlayer = (user: User) => ({
	name: user.name,
	steamId: user.steamId,
	userId: new mongoose.Types.ObjectId(user.id),
});

const setBracket = (user: User, ageBracket: string) =>
	UserModel.updateOne({ _id: user.id }, { $set: { ageBracket } });

beforeAll(async () => {
	await resetTestDatabase();
	owner = await makeUser("Pet Owner");
	other = await makeUser("Passer By");
}, 60_000);

afterAll(async () => {
	setAgeChecksForTests(false);
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

/** Send `body` as `user`; a new Idempotency-Key unless one is given. */
async function send<T>(
	method: "POST" | "PUT",
	path: string,
	body: unknown,
	{ key, user }: { key?: string; user?: User } = {}
) {
	keys += 1;
	const res = await app.request(path, {
		body: JSON.stringify(body),
		headers: {
			"content-type": "application/json",
			"idempotency-key": key ?? `pets-test-key-${keys}`,
			origin,
			...(user ? { cookie: user.cookie } : {}),
		},
		method,
	});
	const json = (await res.json()) as T & { error?: { code?: string } };
	return { body: json, code: json.error?.code, status: res.status };
}

async function giveItem(user: User, type: string, name: string, fn?: string) {
	const item = await makeStoreItem({ function: fn, name, type });
	const [id] = await grantItems(asPlayer(user), item._id, 1, undefined, {
		cause: TEST_CAUSE,
	});
	return String(id);
}

describe("POST /api/pets/hatch", () => {
	test("needs a sign-in and the 18+ answer", async () => {
		const eggId = await giveItem(owner, PET_EGG_ITEM_TYPE, "Pet Egg");
		const path = "/api/pets/hatch";
		expect((await send("POST", path, { eggId })).status).toBe(401);

		setAgeChecksForTests(true);
		await setBracket(owner, "16plus");
		const young = await send("POST", path, { eggId }, { user: owner });
		expect(young.status).toBe(403);
		expect(young.code).toBe("ADULT_CONFIRMATION_REQUIRED");
		expect(await InventoryItemModel.exists({ _id: eggId })).not.toBeNull();

		await setBracket(owner, "18plus");
		const adult = await send("POST", path, { eggId }, { user: owner });
		setAgeChecksForTests(false);
		expect(adult.status).toBe(200);
	});

	test("a retry with the same key gives the same one pet", async () => {
		const eggId = await giveItem(owner, PET_EGG_ITEM_TYPE, "Retry Egg");
		const pets = () =>
			InventoryItemModel.countDocuments({
				pet: { $exists: true },
				userId: asPlayer(owner).userId,
			});
		const before = await pets();
		const once = { key: "pets-hatch-retry", user: owner };
		const first = await send<HatchPetResponse>(
			"POST",
			"/api/pets/hatch",
			{ eggId },
			once
		);
		const again = await send<HatchPetResponse>(
			"POST",
			"/api/pets/hatch",
			{ eggId },
			once
		);
		expect(first.status).toBe(200);
		expect(first.body.eggId).toBe(eggId);
		expect(again.body.pet.id).toBe(first.body.pet.id);
		expect(await pets()).toBe(before + 1);
		// With another key the egg is gone, and no second pet comes of it.
		const late = await send(
			"POST",
			"/api/pets/hatch",
			{ eggId },
			{ user: owner }
		);
		expect(late.code).toBe("ITEM_NOT_FOUND");
		expect(await pets()).toBe(before + 1);
	});

	test("the odds are public and add up", async () => {
		const { body, status } = await get<PetOddsResponse>("/api/pets/odds");
		expect(status).toBe(200);
		const sum = body.rarities.reduce((all, row) => all + row.chancePct, 0);
		expect(sum).toBeCloseTo(100, 6);
	});
});

describe("a player's pets", () => {
	test("are listed, fed and named by their owner only", async () => {
		const pet = await givePet(asPlayer(owner), { food: 10 });
		await giveItem(
			owner,
			PET_FOOD_ITEM_TYPE,
			"Bread",
			petFoodFunction("bread")
		);
		expect((await get("/api/pets")).status).toBe(401);
		const list = await get<PetsResponse>("/api/pets", owner);
		expect(list.body.pets.map((row) => row.id)).toContain(pet.id);
		expect(list.body.foods).toMatchObject([{ count: 1, key: "bread" }]);

		const feed = `/api/pets/${pet.id}/feed`;
		const meal = { food: "bread" };
		const theirs = await send("POST", feed, meal, { user: other });
		expect(theirs.code).toBe("ITEM_NOT_FOUND");
		const fed = await send<FeedPetResponse>("POST", feed, meal, {
			user: owner,
		});
		expect(fed.body).toMatchObject({
			favourite: false,
			left: 0,
			pet: { food: 30, hunger: "hungry" },
		});

		const path = `/api/pets/${pet.id}/name`;
		const named = await send<RenamePetResponse>(
			"PUT",
			path,
			{ name: "Rex" },
			{ user: owner }
		);
		expect(named.body.pet.name).toBe("Rex");
		const bad = await send("PUT", path, { name: "kys" }, { user: owner });
		expect(bad.code).toBe("NAME_NOT_ALLOWED");
		const foreign = await send("PUT", path, { name: "Me" }, { user: other });
		expect(foreign.code).toBe("ITEM_NOT_FOUND");
	});
});

describe("GET /api/pets/:id", () => {
	test("shows the pet and its owner, not its hunger or hidden genes", async () => {
		const { id } = await givePet(asPlayer(owner), { food: 10, name: "Rex" });
		const { body, status } = await get<PublicPetResponse>(`/api/pets/${id}`);
		expect(status).toBe(200);
		expect(body.owner).toMatchObject({
			name: owner.name,
			steamId: owner.steamId,
		});
		expect(body.pet).toMatchObject({ id, level: 10, name: "Rex" });
		for (const key of ["food", "genes", "hunger", "perksNow"]) {
			expect(body.pet).not.toHaveProperty(key);
		}
		expect(JSON.stringify(body)).not.toContain("hidden");
	});

	test("answers 404 for no pet and 403 for a private inventory", async () => {
		interface Refusal {
			error?: { code?: string };
		}
		const none = await get<Refusal>(
			`/api/pets/${String(new mongoose.Types.ObjectId())}`
		);
		expect(none.status).toBe(404);

		const { id } = await givePet(asPlayer(owner));
		const { userId } = asPlayer(owner);
		await ProfileModel.updateOne(
			{ userId },
			{ $set: { "settings.privateInventory": true } }
		);
		const theirs = await get<Refusal>(`/api/pets/${id}`, other);
		expect(theirs.status).toBe(403);
		expect(theirs.body.error?.code).toBe("PRIVATE_INVENTORY");
		expect((await get(`/api/pets/${id}`, owner)).status).toBe(200);
	});
});
