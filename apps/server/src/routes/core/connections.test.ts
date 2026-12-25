// Settings > Connections: Steam (never unlinked) and the linked Discord and
// GitHub accounts: listing, showing on the profile and unlinking, each only on
// my own account, through the real app and Better Auth sessions.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import type { Connections } from "@hype/contracts/core";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

const DB_URL = SERVER_TEST_DB_URL;
process.env.DATABASE_URL = DB_URL;
process.env.JOBS_ENABLED = "false";

const {
	AccountModel,
	DeviceSessionModel,
	GamePlayerRevModel,
	mongoose,
	ProfileModel,
	SessionModel,
	UserModel,
} = await import("@hype/db");
const { createApp } = await import("../../app");
const { auth } = await import("../../services");
const { ENV } = await import("../../env.server");

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;

interface Login {
	cookie: string;
	sessionId: string;
	token: string;
}
interface TestUser extends Login {
	id: string;
	steamId: string;
}

async function login(userId: string): Promise<Login> {
	const ctx = await auth.$context;
	const session = await ctx.internalAdapter.createSession(userId);
	const signature = createHmac("sha256", ENV.BETTER_AUTH_SECRET)
		.update(session.token)
		.digest("base64");
	return {
		cookie: `hype.session_token=${encodeURIComponent(`${session.token}.${signature}`)}`,
		sessionId: String(session.id),
		token: session.token,
	};
}

let seq = 0;
async function makeUser(profile: Record<string, unknown> = {}) {
	seq += 1;
	const steamId = String(76_561_198_310_000_000n + BigInt(seq));
	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{
			email: `${steamId}@steam.invalid`,
			emailVerified: false,
			name: `conn-${seq}`,
			steamId,
		},
		{ method: "admin" }
	);
	await ProfileModel.create({
		name: `conn-${seq}`,
		steamId,
		userId: new mongoose.Types.ObjectId(user.id),
		...profile,
	});
	return { id: user.id, steamId, ...(await login(user.id)) } as TestUser;
}

const call = (
	method: string,
	path: string,
	as: { cookie: string },
	body?: unknown
) =>
	app.request(path, {
		...(body === undefined ? {} : { body: JSON.stringify(body) }),
		headers: {
			"content-type": "application/json",
			cookie: as.cookie,
			origin: ORIGIN,
		},
		method,
	});

/** The profile revision game servers compare, undefined before the first. */
const gameProfileRev = async (steamId: string) =>
	(
		await GamePlayerRevModel.findOne({ steamId }).lean<{
			revs?: Record<string, string>;
		}>()
	)?.revs?.profile;

beforeAll(async () => {
	await resetTestDatabase();
	await Promise.all([
		UserModel.init(),
		ProfileModel.init(),
		SessionModel.init(),
		DeviceSessionModel.init(),
		AccountModel.init(),
	]);
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("/api/core/settings/connections", () => {
	test("DELETE /connections/discord removes only my Discord link", async () => {
		const a = await makeUser();
		const b = await makeUser();
		const now = new Date();
		await AccountModel.collection.insertMany([
			{
				accountId: "d-a",
				createdAt: now,
				providerId: "discord",
				updatedAt: now,
				userId: new mongoose.Types.ObjectId(a.id),
			},
			{
				accountId: "d-b",
				createdAt: now,
				providerId: "discord",
				updatedAt: now,
				userId: new mongoose.Types.ObjectId(b.id),
			},
			{
				accountId: a.steamId,
				createdAt: now,
				providerId: "steam",
				updatedAt: now,
				userId: new mongoose.Types.ObjectId(a.id),
			},
		]);
		const res = await call(
			"DELETE",
			"/api/core/settings/connections/discord",
			a
		);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ removed: true });
		expect(await AccountModel.countDocuments({ providerId: "discord" })).toBe(
			1
		);
		expect(await AccountModel.countDocuments({ accountId: "d-b" })).toBe(1);
		expect(await AccountModel.countDocuments({ providerId: "steam" })).toBe(1);
		const again = await call(
			"DELETE",
			"/api/core/settings/connections/discord",
			a
		);
		expect(await again.json()).toEqual({ removed: false });
	});

	test("GET /connections lists Discord and GitHub with their profile setting and the Contributor repos", async () => {
		const a = await makeUser();
		const now = new Date("2026-12-14T06:17:00Z");
		await AccountModel.collection.insertMany([
			{
				accountId: "gh-a",
				contributions: [{ commits: 4, repo: "titantf/hype" }],
				contributionsSyncedAt: now,
				createdAt: now,
				providerId: "github",
				updatedAt: now,
				userId: new mongoose.Types.ObjectId(a.id),
				username: "octo-a",
			},
			{
				accountId: "d-conn",
				createdAt: now,
				providerId: "discord",
				updatedAt: now,
				userId: new mongoose.Types.ObjectId(a.id),
			},
		]);
		const res = await call("GET", "/api/core/settings/connections", a);
		expect(res.status).toBe(200);
		const body = (await res.json()) as Connections;
		expect(body.github).toEqual({
			accountId: "gh-a",
			contributions: [{ commits: 4, repo: "titantf/hype" }],
			contributor: true,
			contributorTitle: "auto",
			linkedAt: now.toISOString(),
			showOnProfile: true,
			syncedAt: now.toISOString(),
			username: "octo-a",
		});
		// Discord is hidden from the profile until the player turns it on.
		expect(body.discord).toMatchObject({
			messageMe: false,
			showOnProfile: false,
			username: null,
		});
		expect(typeof body.githubEnabled).toBe("boolean");
		expect(typeof body.discordEnabled).toBe("boolean");
		expect(body.steam.steamId).toBe(a.steamId);
	});

	test("a contributor by merged pull requests alone has the title choice, and game servers follow each change", async () => {
		const byLevel = await makeUser();
		const nothing = await makeUser();
		const now = new Date();
		const row = (owner: TestUser, accountId: string) => ({
			accountId,
			contributions: [],
			createdAt: now,
			providerId: "github",
			updatedAt: now,
			userId: new mongoose.Types.ObjectId(owner.id),
			username: accountId,
		});
		await AccountModel.collection.insertMany([
			{ ...row(byLevel, "gh-level"), githubMergedPrs: 2 },
			row(nothing, "gh-nothing"),
		]);
		const contributor = async (as: TestUser) => {
			const res = await call("GET", "/api/core/settings/connections", as);
			return ((await res.json()) as Connections).github?.contributor;
		};
		expect(await contributor(byLevel)).toBe(true);
		expect(await contributor(nothing)).toBe(false);

		// The icon in game chat hides with the link and goes with it.
		const path = "/api/core/settings/connections/github";
		const forget = () =>
			GamePlayerRevModel.deleteMany({ steamId: byLevel.steamId });
		await forget();
		await call("PATCH", path, byLevel, { showOnProfile: false });
		expect(await gameProfileRev(byLevel.steamId)).toBeString();
		await forget();
		await call("DELETE", path, byLevel);
		expect(await gameProfileRev(byLevel.steamId)).toBeString();
	});

	test("PATCH /connections/:provider shows or hides only my linked account", async () => {
		const a = await makeUser();
		const b = await makeUser();
		const now = new Date();
		await AccountModel.collection.insertMany([
			{
				accountId: "gh-patch-a",
				createdAt: now,
				providerId: "github",
				updatedAt: now,
				userId: new mongoose.Types.ObjectId(a.id),
				username: "octo-patch",
			},
			{
				accountId: "gh-patch-b",
				createdAt: now,
				providerId: "github",
				updatedAt: now,
				userId: new mongoose.Types.ObjectId(b.id),
				username: "octo-other",
			},
		]);
		const res = await call(
			"PATCH",
			"/api/core/settings/connections/github",
			a,
			{ showOnProfile: false }
		);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({
			contributorTitle: "auto",
			showOnProfile: false,
		});
		const mine = await AccountModel.findOne({ accountId: "gh-patch-a" }).lean();
		expect(mine?.showOnProfile).toBe(false);
		const theirs = await AccountModel.findOne({
			accountId: "gh-patch-b",
		}).lean();
		expect(theirs?.showOnProfile).toBeUndefined();

		const notLinked = await call(
			"PATCH",
			"/api/core/settings/connections/discord",
			a,
			{ showOnProfile: true }
		);
		expect(notLinked.status).toBe(404);
		expect(await notLinked.json()).toMatchObject({
			error: { code: "NOT_LINKED" },
		});

		const steam = await call(
			"PATCH",
			"/api/core/settings/connections/steam",
			a,
			{ showOnProfile: false }
		);
		expect(steam.status).toBe(400);
		const extra = await call(
			"PATCH",
			"/api/core/settings/connections/github",
			a,
			{ accountId: "x", showOnProfile: true }
		);
		expect(extra.status).toBe(400);
	});

	test("PATCH /connections/discord lets the bot message only me, until I unlink", async () => {
		const a = await makeUser();
		const b = await makeUser();
		const now = new Date();
		const row = (owner: TestUser, accountId: string, providerId: string) => ({
			accountId,
			createdAt: now,
			providerId,
			updatedAt: now,
			userId: new mongoose.Types.ObjectId(owner.id),
		});
		await AccountModel.collection.insertMany([
			row(a, "d-msg-a", "discord"),
			row(a, "gh-msg-a", "github"),
			row(b, "d-msg-b", "discord"),
		]);
		const path = "/api/core/settings/connections/discord";
		const on = await call("PATCH", path, a, { messageMe: true });
		expect(on.status).toBe(200);
		expect(await on.json()).toEqual({
			messageMe: true,
			showInChat: true,
			showOnProfile: false,
		});
		const listed = async (who: TestUser) =>
			(
				(await (
					await call("GET", "/api/core/settings/connections", who)
				).json()) as Connections
			).discord?.messageMe;
		expect(await listed(a)).toBe(true);
		expect(await listed(b)).toBe(false);
		const github = await call(
			"PATCH",
			"/api/core/settings/connections/github",
			a,
			{ messageMe: true }
		);
		expect(github.status).toBe(400);
		// The choice goes with the link.
		await call("DELETE", path, a);
		await AccountModel.collection.insertOne(row(a, "d-msg-a", "discord"));
		expect(await listed(a)).toBe(false);
	});

	test("PATCH /connections/github stores where I wear the Contributor title", async () => {
		const a = await makeUser();
		const b = await makeUser();
		const now = new Date();
		const row = (owner: TestUser, accountId: string, providerId: string) => ({
			accountId,
			contributions: [{ commits: 2, repo: "titantf/hype" }],
			createdAt: now,
			providerId,
			updatedAt: now,
			userId: new mongoose.Types.ObjectId(owner.id),
			username: accountId,
		});
		await AccountModel.collection.insertMany([
			row(a, "gh-wear-a", "github"),
			row(b, "gh-wear-b", "github"),
			row(a, "d-wear-a", "discord"),
		]);
		const path = "/api/core/settings/connections/github";
		const stored = async (accountId: string) =>
			(await AccountModel.findOne({ accountId }).lean())?.contributorTitle;

		const off = await call("PATCH", path, a, { contributorTitle: "off" });
		expect(off.status).toBe(200);
		expect(await off.json()).toEqual({
			contributorTitle: "off",
			showOnProfile: true,
		});
		expect(await stored("gh-wear-a")).toBe("off");
		expect(await stored("gh-wear-b")).toBeUndefined();
		const listed = (await (
			await call("GET", "/api/core/settings/connections", a)
		).json()) as Connections;
		expect(listed.github?.contributorTitle).toBe("off");
		// The public profile follows: the badge is off, the login stays.
		const { getProfileView } = await import("../../services/social/profiles");
		const profile = (await getProfileView(a.steamId, null)) as {
			contributor: unknown;
			links: { github: { login: string } | null };
		};
		expect(profile.contributor).toBeNull();
		expect(profile.links.github?.login).toBe("gh-wear-a");

		// Both settings in one save; the other keeps its value otherwise.
		const both = await call("PATCH", path, a, {
			contributorTitle: "always",
			showOnProfile: false,
		});
		expect(await both.json()).toEqual({
			contributorTitle: "always",
			showOnProfile: false,
		});
		const shown = await call("PATCH", path, a, { showOnProfile: true });
		expect(await shown.json()).toEqual({
			contributorTitle: "always",
			showOnProfile: true,
		});

		for (const [provider, body] of [
			["github", { contributorTitle: "sometimes" }],
			["github", {}],
			["discord", { contributorTitle: "off" }],
		] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: three calls in order
			const res = await call(
				"PATCH",
				`/api/core/settings/connections/${provider}`,
				a,
				body
			);
			expect({ body, status: res.status }).toEqual({ body, status: 400 });
		}
		expect(await stored("d-wear-a")).toBeUndefined();
		expect(await stored("gh-wear-a")).toBe("always");
	});

	test("DELETE /connections/github removes my GitHub link and its Contributor data; Steam can't be unlinked", async () => {
		const a = await makeUser();
		const now = new Date();
		await AccountModel.collection.insertMany([
			{
				accountId: "gh-del-a",
				contributions: [{ commits: 1, repo: "titantf/hype" }],
				createdAt: now,
				providerId: "github",
				updatedAt: now,
				userId: new mongoose.Types.ObjectId(a.id),
				username: "octo-del",
			},
			{
				accountId: a.steamId,
				createdAt: now,
				providerId: "steam",
				updatedAt: now,
				userId: new mongoose.Types.ObjectId(a.id),
			},
		]);
		const res = await call(
			"DELETE",
			"/api/core/settings/connections/github",
			a
		);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ removed: true });
		expect(await AccountModel.countDocuments({ accountId: "gh-del-a" })).toBe(
			0
		);

		const steam = await call(
			"DELETE",
			"/api/core/settings/connections/steam",
			a
		);
		expect(steam.status).toBe(400);
		expect(
			await AccountModel.countDocuments({
				providerId: "steam",
				userId: new mongoose.Types.ObjectId(a.id),
			})
		).toBe(1);
		// Better Auth's own unlink endpoint is closed for every provider.
		const direct = await app.request("/api/auth/unlink-account", {
			body: JSON.stringify({ providerId: "steam" }),
			headers: {
				"content-type": "application/json",
				cookie: a.cookie,
				origin: ORIGIN,
			},
			method: "POST",
		});
		expect(direct.status).toBe(403);
		expect(
			await AccountModel.countDocuments({
				providerId: "steam",
				userId: new mongoose.Types.ObjectId(a.id),
			})
		).toBe(1);
	});
});
