// HTTP checks of the community titles (/api/admin/community-titles and
// /api/admin/users/:id/community-titles, #192): only root changes them, every
// change is in the staff log, and a holder can do nothing more than before.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHmac, randomUUID } from "node:crypto";
import type {
	CommunityTitle,
	PlayerCommunityTitles,
} from "@hype/contracts/community-titles";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";

const {
	IdempotencyRecordModel,
	InventoryItemModel,
	mongoose,
	ProfileModel,
	RoleGrantModel,
	ServerLogModel,
	StoreItemModel,
	TitleGrantModel,
	UserModel,
} = await import("@hype/db");
const { createApp } = await import("../../app");
const { auth } = await import("../../services");
const { ENV } = await import("../../env.server");
const { staffRights } = await import("../../services/game/server-admin");
const { ensureRoleTitleDefinitions } = await import(
	"../../services/titles/role-sync"
);
const { roleTitleSyncsSettled } = await import(
	"../../services/titles/role-sync-soon"
);

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;

interface TestUser {
	cookie: string;
	id: string;
	steamId: string;
}

let seq = 0;
async function makeUser(role: string): Promise<TestUser> {
	seq += 1;
	const steamId = String(76_561_198_420_000_000n + BigInt(seq));
	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{
			email: `${steamId}@steam.invalid`,
			emailVerified: false,
			name: `${role}-${seq}`,
			role,
		},
		{ method: "admin" }
	);
	await UserModel.updateOne({ _id: user.id }, { $set: { steamId } });
	await ProfileModel.create({
		name: `${role}-${seq}`,
		steamId,
		userId: user.id,
	});
	const session = await ctx.internalAdapter.createSession(user.id);
	const signature = createHmac("sha256", ENV.BETTER_AUTH_SECRET)
		.update(session.token)
		.digest("base64");
	return {
		cookie: `hype.session_token=${encodeURIComponent(`${session.token}.${signature}`)}`,
		id: user.id,
		steamId,
	};
}

const call = (method: string, path: string, user: TestUser, body?: unknown) => {
	const headers: Record<string, string> = {
		cookie: user.cookie,
		origin: ORIGIN,
	};
	if (method !== "GET") {
		headers["idempotency-key"] = randomUUID();
	}
	if (body !== undefined) {
		headers["content-type"] = "application/json";
	}
	return app.request(path, {
		body: body === undefined ? undefined : JSON.stringify(body),
		headers,
		method,
	});
};

const LIST = "/api/admin/community-titles";
const reason = "Runs the map workshop";
const newTitle = { color: "#12ab34", name: "Event Planner", reason };
const titlesPath = (user: TestUser) =>
	`/api/admin/users/${user.id}/community-titles`;

/** The slugs of the titles an answer says the player holds. */
const heldIn = async (res: Response) =>
	((await res.json()) as PlayerCommunityTitles).titles
		.filter((title) => title.since !== null)
		.map((title) => title.title);

const copiesOf = (user: TestUser) =>
	InventoryItemModel.countDocuments({
		userId: new mongoose.Types.ObjectId(user.id),
	});

const logLines = async () =>
	(await ServerLogModel.find().lean()).map((line) => line.message ?? "");

let mod: TestUser;
let admin: TestUser;
let root: TestUser;
let member: TestUser;

beforeAll(async () => {
	await resetTestDatabase();
	await Promise.all(
		[
			UserModel,
			ProfileModel,
			IdempotencyRecordModel,
			InventoryItemModel,
			RoleGrantModel,
			ServerLogModel,
			StoreItemModel,
			TitleGrantModel,
		].map((m) => m.init())
	);
	await ensureRoleTitleDefinitions();
	mod = await makeUser("mod");
	admin = await makeUser("admin");
	root = await makeUser("root");
	member = await makeUser("user");
}, 60_000);

afterAll(async () => {
	await roleTitleSyncsSettled();
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

describe("community titles", () => {
	test("staff read the list, a member cannot", async () => {
		expect((await call("GET", titlesPath(member), member)).status).toBe(403);
		const res = await call("GET", titlesPath(member), mod);
		expect(res.status).toBe(200);
		const { titles } = (await res.json()) as PlayerCommunityTitles;
		expect(titles.map(({ name, since }) => [name, since])).toEqual([
			["Community Manager", null],
			["Discord Manager", null],
			["Map Designer", null],
			["SFM Artist", null],
			["Stats Rebalancer", null],
			["Workshop Manager", null],
		]);
	});

	test("only root gives, takes or adds one; a refusal changes nothing", async () => {
		const path = `${titlesPath(member)}/map-designer`;
		const items = await StoreItemModel.countDocuments();
		for (const user of [member, mod, admin]) {
			// biome-ignore lint/performance/noAwaitInLoops: one role after the other
			const answers = await Promise.all([
				call("PUT", path, user, { reason }),
				call("DELETE", path, user, { reason }),
				call("POST", LIST, user, newTitle),
			]);
			expect(answers.map((res) => res.status)).toEqual([403, 403, 403]);
		}
		expect(await TitleGrantModel.countDocuments()).toBe(0);
		expect(await copiesOf(member)).toBe(0);
		expect(await StoreItemModel.countDocuments()).toBe(items);
		expect((await logLines()).join("\n")).not.toContain("community title");
	});

	test("refuses no reason, a bad or unknown title, and yourself", async () => {
		const statusOf = async (path: string, body: unknown) =>
			(await call("PUT", path, root, body)).status;
		const list = titlesPath(member);
		expect(await statusOf(`${list}/map-designer`, {})).toBe(400);
		expect(await statusOf(`${list}/Map%20Designer`, { reason })).toBe(400);
		expect(await statusOf(`${list}/role.admin`, { reason })).toBe(400);
		expect(await statusOf(`${list}/lead-chef`, { reason })).toBe(404);
		expect(await statusOf(`${titlesPath(root)}/map-designer`, { reason })).toBe(
			400
		);
		expect(await TitleGrantModel.countDocuments()).toBe(0);
		expect((await logLines()).join("\n")).not.toContain("community title");
	});

	test("root gives one and takes it back, each once in the staff log", async () => {
		const path = `${titlesPath(member)}/map-designer`;
		const given = await call("PUT", path, root, { reason });
		expect(given.status).toBe(200);
		expect(await heldIn(given)).toEqual(["map-designer"]);
		expect(await copiesOf(member)).toBe(1);
		expect((await call("PUT", path, root, { reason })).status).toBe(409);
		expect(await copiesOf(member)).toBe(1);

		const why = { reason: "Stepped down" };
		const taken = await call("DELETE", path, root, why);
		expect(taken.status).toBe(200);
		expect(await heldIn(taken)).toEqual([]);
		expect(await copiesOf(member)).toBe(0);
		expect((await call("DELETE", path, root, why)).status).toBe(404);

		const lines = await ServerLogModel.find({ actorId: root.id }).lean();
		const about = lines
			.map((line) => line.message ?? "")
			.filter((message) => message.includes("community title"));
		expect(about).toHaveLength(2);
		expect(about.join("\n")).toContain(
			`gave "${member.steamId}" the community title Map Designer (${reason})`
		);
		expect(about.join("\n")).toContain(
			`took the community title Map Designer from "${member.steamId}" (Stepped down)`
		);
	});

	test("root adds a title once, never one that is already a title", async () => {
		const added = await call("POST", LIST, root, newTitle);
		expect(added.status).toBe(200);
		expect((await added.json()) as CommunityTitle).toMatchObject({
			look: "12AB34",
			name: "Event Planner",
			title: "event-planner",
		});
		const item = await StoreItemModel.findOne({
			titleKey: "community.event-planner",
		}).lean();
		expect(item).toMatchObject({
			isGiftable: false,
			isMarketable: false,
			isTradable: false,
			price: 0,
		});
		for (const name of ["Event Planner", "event  planner", "Admin", "mod"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one name after the other
			const res = await call("POST", LIST, root, { ...newTitle, name });
			expect(res.status).toBe(409);
		}
		for (const bad of [
			{ name: "<b>Boss</b>" },
			{ color: "gold" },
			{ reason: "" },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one body after the other
			const res = await call("POST", LIST, root, { ...newTitle, ...bad });
			expect(res.status).toBe(400);
		}
		const lines = (await logLines()).filter((line) => line.includes("added"));
		expect(lines).toHaveLength(1);
		expect(lines[0]).toContain(
			`added the community title Event Planner to the list, colour 12AB34 (${reason})`
		);
	});

	test("a player with every title has no permission from any", async () => {
		const holder = await makeUser("user");
		const res = await call("GET", titlesPath(holder), root);
		const { titles } = (await res.json()) as PlayerCommunityTitles;
		for (const { title } of titles) {
			// biome-ignore lint/performance/noAwaitInLoops: one title after the other
			const given = await call("PUT", `${titlesPath(holder)}/${title}`, root, {
				reason,
			});
			expect(given.status).toBe(200);
		}
		expect(await copiesOf(holder)).toBe(titles.length);

		const user = await UserModel.findById(holder.id).lean();
		expect(user?.role).toBe("user");
		expect(
			await RoleGrantModel.countDocuments({ steamId: holder.steamId })
		).toBe(0);
		const server = { _id: new mongoose.Types.ObjectId() };
		expect(
			await staffRights(holder.steamId, holder.id, new Date(), server)
		).toMatchObject({
			ban: false,
			flags: "",
			immunity: 0,
			root: false,
			siteRole: "user",
			unban: false,
		});
		const refused = await Promise.all([
			call("GET", "/api/admin/users", holder),
			call("GET", titlesPath(member), holder),
			call("PUT", `${titlesPath(member)}/map-designer`, holder, { reason }),
			call("POST", LIST, holder, newTitle),
		]);
		expect(refused.map((r) => r.status)).toEqual([403, 403, 403, 403]);
	});
});
