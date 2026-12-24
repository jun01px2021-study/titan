// /api/flair/designs over HTTP: sign-in, bodies, the member's own picture as
// the scene, a visitor's report, and staff removing the picture.
import { describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import {
	type ThemeDesign,
	themeDesignSavedSchema,
	themeDesignSchema,
	themeDesignsSchema,
	themeDesignWornSchema,
} from "@hype/contracts/theme-designs";

import {
	app,
	db,
	expectError,
	makeUser,
	ORIGIN,
	objects,
	registerMediaUploadSuite,
	remove,
	type SessionUser,
	uploaded,
} from "../services/media/testing/kit";
import { png } from "../services/page-background/testing/pictures";

registerMediaUploadSuite();

const DAY_MS = 86_400_000;
const NAME = "Winter";
const CROP = { x: 50, y: 50, zoom: 1 };
const DAY = {
	button: "#7a4300",
	card: "#ffffff",
	page: "#f4efe4",
	text: "#221a10",
};
const COLOURS = {
	button: "#ffc46b",
	card: "#1d2230",
	page: "#10131c",
	text: "#f2f4fa",
};
const LOOK = {
	day: DAY,
	motion: "none",
	night: COLOURS,
	pieces: {},
	scene: { id: "upward", kind: "ready" },
};

const pictureLook = (upload: string) => ({
	...LOOK,
	scene: { desktop: CROP, kind: "picture", phone: CROP, upload },
});

const request = (
	user: SessionUser | null,
	method: string,
	path: string,
	body?: unknown
): Promise<Response> =>
	Promise.resolve(
		app.request(`/api${path}`, {
			body: body === undefined ? undefined : JSON.stringify(body),
			headers: {
				...(body !== undefined && { "content-type": "application/json" }),
				"idempotency-key": randomUUID(),
				origin: ORIGIN,
				...(user && { cookie: user.cookie }),
			},
			method,
		})
	);

const designs = (
	user: SessionUser | null,
	method: string,
	path = "",
	body?: unknown
) => request(user, method, `/flair/designs${path}`, body);

async function member(): Promise<SessionUser> {
	const user = await makeUser();
	await db.ProfileModel.updateOne(
		{ userId: user.id },
		{ plusUntil: new Date(Date.now() + 30 * DAY_MS) }
	);
	return user;
}

async function started(user: SessionUser, look: unknown): Promise<ThemeDesign> {
	const res = await designs(user, "POST", "", { look, name: NAME });
	expect(res.status).toBe(201);
	return themeDesignSchema.parse(await res.json());
}

async function savedBy(
	user: SessionUser,
	look: unknown = LOOK
): Promise<string> {
	const { id } = await started(user, look);
	const saved = await designs(user, "POST", `/${id}/save`, {
		look,
		name: NAME,
	});
	themeDesignSavedSchema.parse(await saved.json());
	return id;
}

async function wornWith(user: SessionUser, upload: string): Promise<string> {
	const id = await savedBy(user, pictureLook(upload));
	const res = await designs(user, "POST", `/${id}/wear`, {
		places: ["profile", "site"],
	});
	themeDesignWornSchema.parse(await res.json());
	return id;
}

const listed = async (user: SessionUser) =>
	themeDesignsSchema.parse(await (await designs(user, "GET")).json());

describe("/api/flair/designs", () => {
	test("needs a sign-in, and Titan+ to start one", async () => {
		expect((await designs(null, "GET")).status).toBe(401);
		const user = await makeUser();
		expect(await listed(user)).toEqual({
			designs: [],
			limit: 5,
			plus: false,
			worn: null,
			wornSite: null,
		});
		const res = await designs(user, "POST", "", { look: LOOK, name: NAME });
		await expectError(res, 403, "PLUS_REQUIRED");
	});

	test("only its owner wears a design, and only with Titan+", async () => {
		const [owner, other] = [await member(), await member()];
		const { id } = await started(owner, LOOK);
		const body = { look: LOOK, name: NAME };
		expect((await designs(owner, "POST", `/${id}/save`, body)).status).toBe(
			200
		);
		const wear = (user: SessionUser | null) =>
			designs(user, "POST", `/${id}/wear`);
		await expectError(await wear(other), 404, "THEME_DESIGN_NOT_FOUND");
		expect((await wear(null)).status).toBe(401);
		await db.ProfileModel.updateOne(
			{ userId: owner.id },
			{ plusUntil: new Date(Date.now() - DAY_MS) }
		);
		await expectError(await wear(owner), 403, "PLUS_REQUIRED");
		expect((await listed(owner)).worn).toBeNull();
		await db.ProfileModel.updateOne(
			{ userId: owner.id },
			{ plusUntil: new Date(Date.now() + DAY_MS) }
		);
		expect((await wear(owner)).status).toBe(200);
		expect((await listed(owner)).worn).toBe(id);
	});

	test("goes on the profile, the whole website, or both (#1947)", async () => {
		const user = await member();
		const id = await savedBy(user);
		const other = await savedBy(user);
		const wear = (design: string, body?: unknown) =>
			designs(user, "POST", `/${design}/wear`, body);
		// Without a body it is the profile.
		expect((await wear(id)).status).toBe(200);
		expect(await listed(user)).toMatchObject({ worn: id, wornSite: null });
		const res = await wear(other, { places: ["site"] });
		const { equipped } = themeDesignWornSchema.parse(await res.json());
		expect(equipped).toMatchObject({
			own: { id },
			siteOwn: { id: other },
			siteTheme: "site-own",
			theme: "theme-own",
		});
		expect(await listed(user)).toMatchObject({ worn: id, wornSite: other });
		// Their account carries it, for the first paint of every page.
		const me = await (await request(user, "GET", "/core/viewer")).text();
		expect(me).toContain('"siteTheme":"site-own"');
		await wear(id, { places: ["profile", "site"] });
		expect(await listed(user)).toMatchObject({ worn: id, wornSite: id });
		for (const places of [[], ["launcher"], "site"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one refusal at a time
			await expectError(await wear(id, { places }), 400, "VALIDATION_ERROR");
		}
		const off = await request(user, "PUT", "/flair/equip", {
			itemId: null,
			kind: "siteTheme",
		});
		expect(off.status).toBe(200);
		expect(await listed(user)).toMatchObject({ worn: id, wornSite: null });
	});

	test("refuses a body that is not a look", async () => {
		const user = await member();
		for (const body of [
			{ look: LOOK, name: "" },
			{ look: { ...LOOK, motion: "lava" }, name: NAME },
			{ look: { ...LOOK, day: { ...COLOURS, page: "red" } }, name: NAME },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one refusal at a time
			const res = await designs(user, "POST", "", body);
			await expectError(res, 400, "VALIDATION_ERROR");
		}
	});

	test("a picture is the member's own upload and wide enough", async () => {
		const [user, other] = [await member(), await member()];
		const theirs = await uploaded(other, png(900, 500));
		const small = await uploaded(user, png(400, 300));
		const send = (upload: string) =>
			designs(user, "POST", "", { look: pictureLook(upload), name: NAME });
		await expectError(await send(theirs.id), 404, "THEME_PICTURE_NOT_FOUND");
		await expectError(await send(small.id), 400, "THEME_PICTURE_TOO_SMALL");
	});

	test("a replaced picture leaves storage with the save", async () => {
		const user = await member();
		const [first, second] = [
			await uploaded(user, png(900, 500)),
			await uploaded(user, png(900, 600)),
		];
		const id = await wornWith(user, first.id);
		expect(objects.size).toBe(2);
		const body = { look: pictureLook(second.id), name: NAME };
		// The saved design still shows the first one while the draft has another.
		await designs(user, "PUT", `/${id}/draft`, body);
		expect(objects.size).toBe(2);
		await designs(user, "POST", `/${id}/save`, body);
		expect([...objects.keys()]).toEqual([`uploads/${second.id}.webp`]);
		await designs(user, "DELETE", `/${id}`);
		expect(objects.size).toBe(0);
	});

	test("a visitor reports it; staff remove the picture, the design stays", async () => {
		const [user, visitor, staff] = [
			await member(),
			await makeUser(),
			await makeUser("admin"),
		];
		const { id: upload, url } = await uploaded(user, png(900, 500));
		const id = await wornWith(user, upload);
		const report = (targetId: string) =>
			request(visitor, "POST", "/support/reports", {
				reason: "Not a picture for a profile",
				targetId,
				type: "profile_theme",
			});
		expect((await report(id)).status).toBe(201);
		await expectError(await report(id), 409, "ALREADY_REPORTED");
		const filed = await db.PlayerReportModel.findOne({
			"ref.id": id,
			"ref.type": "profile_theme",
		}).lean<Record<string, unknown>>();
		expect(JSON.stringify(filed)).toContain(url);

		expect((await remove(staff, upload)).status).toBe(200);
		const { designs: kept, worn } = await listed(user);
		expect(worn).toBe(id);
		expect(kept[0]?.look?.night).toEqual(COLOURS);
		expect(kept[0]?.look?.scene.kind).toBe("blend");
		const profile = await db.ProfileModel.findOne({ userId: user.id }).lean<{
			flair?: Record<string, { look?: { scene?: { kind?: string } } }>;
		}>();
		expect(profile?.flair?.own?.look?.scene?.kind).toBe("blend");
		expect(profile?.flair?.siteOwn?.look?.scene?.kind).toBe("blend");
	});

	test("a design nobody wears cannot be reported", async () => {
		const [user, visitor] = [await member(), await makeUser()];
		const { id } = await started(user, LOOK);
		const res = await request(visitor, "POST", "/support/reports", {
			reason: "Not a picture for a profile",
			targetId: id,
			type: "profile_theme",
		});
		await expectError(res, 404, "NOT_FOUND");
	});
});
