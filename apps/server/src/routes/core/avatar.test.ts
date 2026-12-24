// The Loadout's Avatar slot (#434) through the real app and Better Auth
// sessions: GET/PUT /api/core/avatar, the class portrait PNG, and the Steam
// sign-in that must not undo a chosen picture.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import type { AvatarChoice } from "@hype/contracts/avatar-choice";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const { mongoose, ProfileModel, SessionModel, UserModel } = await import(
	"@hype/db"
);
const { createApp } = await import("../../app");
const { auth } = await import("../../services");
const { ENV } = await import("../../env.server");
const { forgetRemovedAvatar, steamPictureUpdate } = await import(
	"../../services/core/avatar-choice"
);
const { classPortraitSvg } = await import(
	"../../services/core/avatar-portrait"
);

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;
const PATH = "/api/core/avatar";
const STEAM = "https://avatars.steamstatic.com/0123456789abcdef_full.jpg";

interface TestUser {
	cookie: string;
	id: string;
}

async function login(userId: string): Promise<string> {
	const ctx = await auth.$context;
	const session = await ctx.internalAdapter.createSession(userId);
	const signature = createHmac("sha256", ENV.BETTER_AUTH_SECRET)
		.update(session.token)
		.digest("base64");
	return `hype.session_token=${encodeURIComponent(`${session.token}.${signature}`)}`;
}

let seq = 0;
async function makeUser(): Promise<TestUser> {
	seq += 1;
	const steamId = String(76_561_198_320_000_000n + BigInt(seq));
	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{
			email: `${steamId}@steam.invalid`,
			emailVerified: false,
			image: STEAM,
			name: `avatar-${seq}`,
			steamId,
		},
		{ method: "admin" }
	);
	await ProfileModel.create({
		avatar: STEAM,
		name: `avatar-${seq}`,
		steamId,
		userId: new mongoose.Types.ObjectId(user.id),
	});
	return { cookie: await login(user.id), id: user.id };
}

const call = (method: string, path: string, as?: TestUser, body?: unknown) =>
	app.request(path, {
		...(body === undefined ? {} : { body: JSON.stringify(body) }),
		headers: {
			"content-type": "application/json",
			origin: ORIGIN,
			...(as ? { cookie: as.cookie } : {}),
		},
		method,
	});

const choiceOf = async (res: Response) => (await res.json()) as AvatarChoice;
const codeOf = async (res: Response) =>
	((await res.json()) as { error: { code: string } }).error.code;

async function stored(userId: string) {
	const [profile, user] = await Promise.all([
		ProfileModel.findOne({ userId }).lean(),
		UserModel.findById(userId).lean(),
	]);
	return { image: user?.image, profile };
}

beforeAll(async () => {
	await resetTestDatabase();
	await Promise.all([
		UserModel.init(),
		ProfileModel.init(),
		SessionModel.init(),
	]);
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("/api/core/avatar", () => {
	test("signed out is 401", async () => {
		expect((await call("GET", PATH)).status).toBe(401);
		expect((await call("PUT", PATH, undefined, { kind: "steam" })).status).toBe(
			401
		);
	});

	test("a new player shows their Steam picture", async () => {
		const user = await makeUser();
		const res = await call("GET", PATH, user);
		expect(res.status).toBe(200);
		expect(await choiceOf(res)).toEqual({
			avatar: STEAM,
			kind: "steam",
			paint: null,
			steamAvatar: STEAM,
			tfClass: null,
		});
	});

	test("a class portrait becomes the avatar everywhere, and Steam comes back", async () => {
		const user = await makeUser();
		const res = await call("PUT", PATH, user, {
			kind: "class",
			paint: "australium-gold",
			tfClass: "medic",
		});
		expect(res.status).toBe(200);
		const choice = await choiceOf(res);
		expect(choice.kind).toBe("class");
		expect(choice.avatar).toEndWith(
			"/api/core/avatar/class/medic/australium-gold.png"
		);
		expect(choice.steamAvatar).toBe(STEAM);
		const after = await stored(user.id);
		expect(after.profile?.avatar).toBe(choice.avatar);
		expect(after.profile?.steamAvatar).toBe(STEAM);
		expect(after.image).toBe(choice.avatar);

		// The viewer (what the site's menus read) follows at once.
		const viewer = (await (
			await call("GET", "/api/core/viewer", user)
		).json()) as {
			profile: { avatar: string };
			user: { image: string };
		};
		expect(viewer.profile.avatar).toBe(choice.avatar);
		expect(viewer.user.image).toBe(choice.avatar);

		const back = await choiceOf(
			await call("PUT", PATH, user, { kind: "steam" })
		);
		expect(back.avatar).toBe(STEAM);
		expect((await stored(user.id)).image).toBe(STEAM);
	});

	test("a Steam picture that changes while a portrait is worn waits its turn", () => {
		const profile = { avatar: "x", avatarChoice: { kind: "class" } };
		expect(steamPictureUpdate(profile, "new")).toEqual({ steamAvatar: "new" });
		expect(steamPictureUpdate({ avatar: "old" }, "new")).toEqual({
			avatar: "new",
			steamAvatar: "new",
		});
	});

	test("a loadout picture must be the player's own upload", async () => {
		const user = await makeUser();
		const res = await call("PUT", PATH, user, {
			kind: "loadout",
			team: "red",
			tfClass: "soldier",
			upload: "0".repeat(32),
		});
		expect(res.status).toBe(404);
		expect(await codeOf(res)).toBe("AVATAR_UPLOAD_NOT_FOUND");
		expect((await stored(user.id)).profile?.avatar).toBe(STEAM);
	});

	test("the viewer hears when the avatar must be drawn in another pose (#1969)", async () => {
		const user = await makeUser();
		const due = async () =>
			(
				(await (await call("GET", "/api/core/viewer", user)).json()) as {
					avatarDue?: unknown;
				}
			).avatarDue;
		const wear = (kind: string) =>
			ProfileModel.updateOne(
				{ userId: user.id },
				{
					$set: {
						avatarChoice: { kind, tfClass: "spy", upload: "b".repeat(32) },
						wardrobe: { stance: "stance-1" },
					},
				}
			);
		await wear("steam");
		expect(await due()).toBeUndefined();
		await wear("loadout");
		expect(await due()).toEqual({
			act: "stance-1 2",
			tfClass: "spy",
			wardrobe: { stance: "stance-1" },
		});
	});

	test("bad choices are 400", async () => {
		const user = await makeUser();
		const bodies = [
			{ kind: "class", paint: "pink", tfClass: "medic" },
			{ kind: "class", paint: "australium-gold", tfClass: "civilian" },
			{ kind: "loadout", team: "red", tfClass: "spy", upload: "../../x" },
			{
				kind: "loadout",
				team: "pink",
				tfClass: "spy",
				upload: "0".repeat(32),
			},
			{ kind: "gif" },
			{
				kind: "loadout",
				motion: { frames: 17, ms: 2000, upload: "0".repeat(32) },
				team: "red",
				tfClass: "spy",
				upload: "0".repeat(32),
			},
		];
		const answers = await Promise.all(
			bodies.map((body) => call("PUT", PATH, user, body))
		);
		expect(answers.map((res) => res.status)).toEqual(bodies.map(() => 400));
	});

	test("a removed loadout picture puts the Steam picture back", async () => {
		const user = await makeUser();
		const upload = "a".repeat(32);
		await ProfileModel.updateOne(
			{ userId: user.id },
			{
				$set: {
					avatar: "https://media.example/uploads/a.webp",
					avatarChoice: { kind: "loadout", tfClass: "spy", upload },
					steamAvatar: STEAM,
				},
			}
		);
		await forgetRemovedAvatar(upload);
		const after = await stored(user.id);
		expect(after.profile?.avatar).toBe(STEAM);
		expect(after.profile?.avatarChoice?.kind).toBe("steam");
		expect(after.image).toBe(STEAM);
	});
});

describe("GET /api/core/avatar/class/:class/:paint.png", () => {
	test("is a cacheable PNG anyone may embed", async () => {
		const res = await app.request(
			"/api/core/avatar/class/heavy/team-spirit-blu.png"
		);
		expect(res.status).toBe(200);
		expect(res.headers.get("content-type")).toBe("image/png");
		expect(res.headers.get("cache-control")).toBe("public, max-age=604800");
		expect(res.headers.get("cross-origin-resource-policy")).toBe(
			"cross-origin"
		);
		const png = new Uint8Array(await res.arrayBuffer());
		expect([...png.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
	});

	test("an unknown class or paint is not found", async () => {
		const paths = [
			"civilian/team-spirit-blu.png",
			"heavy/pink.png",
			"heavy/team-spirit-blu.svg",
		];
		const answers = await Promise.all(
			paths.map((path) => app.request(`/api/core/avatar/class/${path}`))
		);
		for (const res of answers) {
			expect(res.status).toBe(400);
		}
	});

	test("draws the silhouette on the paint, as the placeholder avatars do", () => {
		const svg = classPortraitSvg(
			'<symbol id="s" viewBox="0 0 10 10"><path fill="currentColor" d="M0 0h10v10z"/></symbol>',
			"australium-gold"
		);
		expect(svg).toContain('width="512"');
		expect(svg).toContain("#e7b53b");
	});
});
