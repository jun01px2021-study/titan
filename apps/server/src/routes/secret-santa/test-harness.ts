// HTTP harness of the Secret Santa route tests: real sessions against the
// app in-process, and an event whose schedule is moved around the real clock.
// The test files set the test database in the environment and then load this
// module with `await import(...)`, so the app below connects to it.
import { createHmac, randomUUID } from "node:crypto";

import {
	InventoryItemModel,
	ProfileModel,
	SecretSantaEntryModel,
	SecretSantaEventModel,
	StoreItemModel,
	UserModel,
} from "@hype/db";

import { createApp } from "../../app";
import { ENV } from "../../env.server";
import { auth } from "../../services";
import type { EventDoc, SantaActor } from "../../services/secret-santa/common";
import { finalMatch, matchWaiting } from "../../services/secret-santa/matching";
import { wrapGift } from "../../services/secret-santa/parcels";
import { createEvent } from "../../services/secret-santa/schedule";
import {
	type FixtureStage,
	scheduleForStage,
} from "../../services/secret-santa/stage-fixture";

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;

export interface TestUser {
	avatar: string;
	cookie: string;
	id: string;
	name: string;
	steamId: string;
}

let n = Math.floor(Math.random() * 50_000);

/** A signed-in account with a profile (no level or hours needed to join). */
export async function makeUser(role = "user"): Promise<TestUser> {
	n += 1;
	const steamId = `7656119811${String(100_000 + n)}`;
	const name = `${role}-santa-${n}-zq`;
	const avatar = `https://avatars.example/face-${n}-zq.jpg`;
	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{ email: `${steamId}@steam.invalid`, emailVerified: false, name, role },
		{ method: "admin" }
	);
	await UserModel.updateOne(
		{ _id: user.id },
		{ $set: { createdAt: new Date("2020-01-01") } }
	);
	await ProfileModel.create({ avatar, name, steamId, userId: user.id });
	const session = await ctx.internalAdapter.createSession(user.id);
	const signature = createHmac("sha256", ENV.BETTER_AUTH_SECRET)
		.update(session.token)
		.digest("base64");
	return {
		avatar,
		cookie: `hype.session_token=${encodeURIComponent(`${session.token}.${signature}`)}`,
		id: user.id,
		name,
		steamId,
	};
}

/** Run async steps one after another (the tests share one database). */
export async function inOrder<T>(
	items: readonly T[],
	run: (item: T, index: number) => Promise<unknown>
): Promise<void> {
	for (const [index, item] of items.entries()) {
		// biome-ignore lint/performance/noAwaitInLoops: test steps run one after another
		await run(item, index);
	}
}

/** The `_id` of the test event. */
export async function eventId() {
	const event = await SecretSantaEventModel.findOne(
		{ year: 2026 },
		{ _id: 1 }
	).lean();
	if (!event) {
		throw new Error("no event");
	}
	return event._id;
}

const MUTATIONS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export interface CallResult {
	// biome-ignore lint/suspicious/noExplicitAny: tests read arbitrary response bodies
	json: any;
	status: number;
	text: string;
}

/**
 * Call `/api<path>`. Mutations get a fresh Idempotency-Key unless `key` is
 * given (`null` sends none).
 */
export async function call(
	method: string,
	path: string,
	user: TestUser | null,
	{ body, key }: { body?: unknown; key?: string | null } = {}
): Promise<CallResult> {
	const headers: Record<string, string> = { origin: ORIGIN };
	if (user) {
		headers.cookie = user.cookie;
	}
	const idempotencyKey =
		key === undefined && MUTATIONS.has(method) ? randomUUID() : key;
	if (idempotencyKey) {
		headers["idempotency-key"] = idempotencyKey;
	}
	if (body !== undefined) {
		headers["content-type"] = "application/json";
	}
	const res = await app.request(`/api${path}`, {
		body: body === undefined ? undefined : JSON.stringify(body),
		headers,
		method,
	});
	const text = await res.text();
	let json: unknown = null;
	try {
		json = text ? JSON.parse(text) : null;
	} catch {
		json = null;
	}
	return { json, status: res.status, text };
}

export const santa = (
	method: string,
	path: string,
	user: TestUser | null,
	opts?: { body?: unknown; key?: string | null }
) => call(method, `/secret-santa${path}`, user, opts);

/** Per-item minimum of the test event: $5.00. */
export const TEST_MIN_CENTS = 500;

/** Create the test event in `stage` (schedule placed around the real clock). */
export async function makeEventAt(stage: FixtureStage): Promise<EventDoc> {
	const event = await createEvent(2026, {
		minItemValueCents: TEST_MIN_CENTS,
		schedule: scheduleForStage(stage, new Date()),
	});
	if (!event) {
		throw new Error("event exists");
	}
	return event;
}

/** Move the event to another stage by rewriting its schedule. */
export async function moveTo(stage: FixtureStage): Promise<void> {
	await SecretSantaEventModel.updateOne(
		{ year: 2026 },
		{ $set: scheduleForStage(stage, new Date()) }
	);
}

/** `count` copies of a fresh $20.00 item in the user's inventory; returns row ids. */
export async function giveItems(user: TestUser, count = 1): Promise<string[]> {
	const item = await StoreItemModel.create({
		name: `Trail ${randomUUID().slice(0, 8)}`,
		price: 2000,
		quality: "Rare",
		type: "Trail",
	});
	const rows = await InventoryItemModel.insertMany(
		Array.from({ length: count }, () => ({
			itemId: item._id,
			steamId: user.steamId,
			userId: user.id,
		}))
	);
	return rows.map((r) => String(r._id));
}

const actorOf = (user: TestUser): SantaActor => ({
	name: user.name,
	role: "user",
	steamId: user.steamId,
	userId: user.id,
});

/**
 * Three players who put a gift in (two items each, card "from <name>") and
 * were matched into one cycle while joining is open: giver -> recipient ->
 * third -> giver.
 */
export async function matchedTrio(): Promise<{
	giver: TestUser;
	players: TestUser[];
	recipient: TestUser;
	third: TestUser;
}> {
	await makeEventAt("join");
	const players = [await makeUser(), await makeUser(), await makeUser()];
	// Through the service, so no player is paired before all three are in.
	await inOrder(players, async (player) =>
		wrapGift(
			actorOf(player),
			{
				card: `from ${player.name}`,
				items: await giveItems(player, 2),
				paper: "pine",
			},
			new Date()
		)
	);
	const matched = await matchWaiting(await eventId(), new Date());
	if (matched !== 3) {
		throw new Error(`matched ${matched} of 3`);
	}
	const first = await SecretSantaEntryModel.findOne({}).lean();
	const byId = new Map(players.map((p) => [p.id, p]));
	const giver = byId.get(String(first?.userId)) as TestUser;
	const recipient = byId.get(String(first?.recipientId)) as TestUser;
	const third = players.find((p) => p !== giver && p !== recipient) as TestUser;
	return { giver, players, recipient, third };
}

/** Joining closes: the event moves on to `waiting` and the last match runs. */
export async function closeJoining(): Promise<void> {
	await moveTo("waiting");
	await finalMatch(await eventId(), new Date());
}

/** Which of a player's identifiers appear in `text` (empty: no trace of them). */
export const traceOf = (text: string, of: TestUser): string[] =>
	(["id", "steamId", "name", "avatar"] as const).filter((key) =>
		text.includes(of[key])
	);
