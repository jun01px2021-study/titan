// /api/pets/breeding and /api/pets/family through the real app (#2017): both
// writes ask for the 18+ answer, a retry pays once, and the tree is public.
//
// Run: bun test src/routes/pets-breeding.routes.test.ts
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import type {
	BreedPetsResponse,
	PetBreedingOddsResponse,
	PetBreedingResponse,
	PetFamilyResponse,
	PetPartnersResponse,
} from "@hype/contracts/pets/breeding-api";

import { setAgeChecksForTests } from "../lib/age-checks";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";

const { mongoose, PetBreedingModel, ProfileModel, UserModel } = await import(
	"@hype/db"
);
const { routeHarness } = await import("../testing/route-harness");
const { givePet } = await import("../services/inventory/pets/testing");
const { app, get, makeUser, origin } = await routeHarness();

type User = Awaited<ReturnType<typeof makeUser>>;

const CREDITS = 1_000_000;
const BREEDING = "/api/pets/breeding";

beforeAll(async () => {
	await resetTestDatabase();
}, 60_000);

afterAll(async () => {
	setAgeChecksForTests(false);
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

/** A player with money and two pets that can breed. */
async function breeder(name: string) {
	const user = await makeUser(name);
	const player = {
		name: user.name,
		steamId: user.steamId,
		userId: new mongoose.Types.ObjectId(user.id),
	};
	await ProfileModel.updateOne(
		{ userId: player.userId },
		{ $set: { credits: CREDITS } }
	);
	const a = await givePet(player, { gender: "female" });
	const b = await givePet(player, { gender: "male" });
	return { petIds: [a.id, b.id] as const, player, user };
}

async function post<T>(
	path: string,
	body: unknown,
	{ key = randomUUID(), user }: { key?: string; user?: User } = {}
) {
	const res = await app.request(path, {
		body: JSON.stringify(body),
		headers: {
			"content-type": "application/json",
			"idempotency-key": key,
			origin,
			...(user ? { cookie: user.cookie } : {}),
		},
		method: "POST",
	});
	const json = (await res.json()) as T & { error?: { code?: string } };
	return { body: json, code: json.error?.code, status: res.status };
}

describe("breeding", () => {
	test("needs a sign-in and the 18+ answer, reads do not", async () => {
		const { petIds, user } = await breeder("Young Breeder");
		const press = { petIds, price: 35_000 };
		expect((await get(BREEDING)).status).toBe(401);
		expect((await post(BREEDING, press)).status).toBe(401);

		setAgeChecksForTests(true);
		await UserModel.updateOne(
			{ _id: user.id },
			{ $set: { ageBracket: "16plus" } }
		);
		const young = await post(BREEDING, press, { user });
		const egg = await get<PetBreedingResponse>(BREEDING, user);
		setAgeChecksForTests(false);
		expect(young.code).toBe("ADULT_CONFIRMATION_REQUIRED");
		expect(egg.body).toEqual({ egg: null, now: expect.any(String) });
	});

	test("a retry with the same key pays once and gives the same egg", async () => {
		const { petIds, player, user } = await breeder("Retry Breeder");
		const [a, b] = petIds;
		const partners = await get<PetPartnersResponse>(
			`/api/pets/${a}/partners`,
			user
		);
		expect(partners.body.partners.map(({ pet }) => pet.id)).toEqual([b]);
		const odds = await get<PetBreedingOddsResponse>(
			`${BREEDING}/odds?a=${a}&b=${b}`,
			user
		);
		expect(odds.status).toBe(200);

		const once = { key: randomUUID(), user };
		const press = { petIds, price: odds.body.price };
		const first = await post<BreedPetsResponse>(BREEDING, press, once);
		const again = await post<BreedPetsResponse>(BREEDING, press, once);
		expect(first.status).toBe(200);
		expect(again.body).toEqual(first.body);
		expect(first.body.balance).toBe(CREDITS - press.price);
		expect(
			await PetBreedingModel.countDocuments({ userId: player.userId })
		).toBe(1);

		const { egg } = first.body;
		const hatch = `${BREEDING}/${egg.id}/hatch`;
		expect((await post(hatch, {}, { user })).code).toBe("EGG_NOT_READY");
		await PetBreedingModel.updateOne(
			{ _id: egg.id },
			{ $set: { readyAt: new Date() } }
		);
		expect((await post(hatch, {}, { user })).status).toBe(200);
		expect((await post(hatch, {}, { user })).code).toBe("EGG_HATCHED");

		// Everyone can see the family.
		const tree = await get<PetFamilyResponse>(
			`/api/pets/family/${egg.parents[0]?.serial}`
		);
		expect(tree.status).toBe(200);
		expect(tree.body.young).toHaveLength(1);
	});

	test("refuses a body that is not two pets and a price", async () => {
		const { petIds, user } = await breeder("Wrong Breeder");
		const [a] = petIds;
		for (const body of [{ petIds }, { petIds: [a], price: 1 }]) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			expect((await post(BREEDING, body, { user })).status).toBe(400);
		}
		const twice = `${BREEDING}/odds?a=${a}&b=${a}`;
		expect((await get(twice, user)).status).toBe(409);
	});
});
