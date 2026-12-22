// /api/core/two-step and the resets through the real app (#484): setting up
// and removing methods, wrong and used codes, passkeys, recovery codes, the
// owner's reset of somebody else and the reset on the server.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { TwoStepChanged, TwoStepStatus } from "@hype/contracts/two-step";

import { clearTestDatabase, resetTestDatabase } from "../../testing/db";
import {
	mintSessionCookie,
	sessionUserFactory,
} from "../../testing/session-users";
import { loadTestApp } from "../../testing/test-app";
import { createTestClient, errorCode } from "../../testing/test-client";

const ADDED_APP = /added an authenticator app/;

const { app, authEnv } = await loadTestApp();
const {
	IdempotencyRecordModel,
	mongoose,
	NotificationModel,
	ServerLogModel,
	SessionModel,
	TwoStepModel,
	TwoStepProofModel,
} = await import("@hype/db");
const {
	addSoftPasskey,
	appCode,
	confirmWithPasskey,
	SoftPasskey,
	setUpApp,
	switchRuleOff,
	switchRuleOn,
} = await import("../../testing/two-step");
const { resetOnServer, rolloutStatus, setEnforceAt, startNotice, switchOff } =
	await import("../../services/two-step/rollout");

const API = "/api/core/two-step";
const call = createTestClient(app, { origin: authEnv.origin });
const makeUser = sessionUserFactory(authEnv, {
	steamIdBase: 76_561_198_484_500_000n,
});
const MINUTE = 60_000;

type Person = Awaited<ReturnType<typeof makeUser>>;

beforeAll(async () => {
	await resetTestDatabase();
	await Promise.all(
		[TwoStepModel, TwoStepProofModel, SessionModel].map((m) => m.init())
	);
	await switchRuleOn();
}, 60_000);

afterAll(async () => {
	await switchRuleOff();
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

const statusOf = async (user: Person) =>
	(await (await call("GET", API, { user })).json()) as TwoStepStatus;
const confirm = (
	user: Person,
	kind: "app" | "recovery",
	code: string,
	action: string | null = null
) => call("POST", `${API}/confirm`, { body: { action, code, kind }, user });
const adminOpen = async (user: Person) =>
	(await call("GET", "/api/admin/staff", { user })).status === 200;
const reset = (user: Person, target: { id: string }) =>
	call("POST", `/api/admin/staff/${target.id}/two-step/reset`, {
		body: { reason: "lost phone" },
		user,
	});

describe("setting up", () => {
	test("the first method needs a fresh Steam sign-in", async () => {
		const mod = await makeUser("mod");
		await SessionModel.updateMany(
			{ userId: mod.id },
			{ $set: { createdAt: new Date(Date.now() - 20 * MINUTE) } }
		);
		const res = await call("POST", `${API}/app/start`, { user: mod });
		expect(res.status).toBe(403);
		expect(await errorCode(res)).toBe("REAUTH_REQUIRED");
		expect((await statusOf(mod)).freshSignIn).toBe(false);
	});

	test("an authenticator app: key, first code, recovery codes", async () => {
		const owner = await makeUser("root");
		const mod = await makeUser("mod");
		const wrong = await call("POST", `${API}/app/verify`, {
			body: { code: "000000" },
			user: mod,
		});
		expect(await errorCode(wrong)).toBe("SETUP_EXPIRED");

		const { recoveryCodes } = await setUpApp(call, mod);
		expect(new Set(recoveryCodes).size).toBe(10);
		const status = await statusOf(mod);
		expect(status).toMatchObject({
			passkeys: [],
			recovery: { left: 10, total: 10 },
			role: "mod",
			state: "ok",
		});
		expect(status.app).not.toBeNull();

		// Nothing readable is stored.
		const stored = JSON.stringify(
			await TwoStepModel.findOne({ userId: mod.id }).lean()
		);
		expect(recoveryCodes.some((code) => stored.includes(code))).toBe(false);

		// The staff log and the person both hear about it.
		expect(
			await ServerLogModel.exists({
				message: ADDED_APP,
			})
		).not.toBeNull();
		expect(
			await NotificationModel.exists({
				recipientId: mod.id,
				type: "security.two_step",
			})
		).not.toBeNull();
		// The owners too: a first method rests on the Steam sign-in alone.
		expect(
			await NotificationModel.exists({
				recipientId: owner.id,
				type: "security.two_step",
			})
		).not.toBeNull();
	});

	test("a passkey: made, used, bound to its account and to one prompt", async () => {
		const admin = await makeUser("admin");
		const passkey = new SoftPasskey(authEnv.origin);
		const added = await addSoftPasskey(call, admin, passkey, "  My   laptop ");
		expect(added.recoveryCodes).toHaveLength(10);
		expect(added.status.passkeys.map((key) => key.name)).toEqual(["My laptop"]);

		const phone = {
			...admin,
			cookie: await mintSessionCookie(authEnv, admin.id),
		};
		expect(await adminOpen(phone)).toBe(false);
		const checked = await confirmWithPasskey(call, phone, passkey);
		expect(checked.status).toBe(200);
		expect(await adminOpen(phone)).toBe(true);

		// An answer to an older prompt is worth nothing.
		const stale = await call("POST", `${API}/confirm`, {
			body: { kind: "passkey", response: passkey.get({ challenge: "b2xk" }) },
			user: phone,
		});
		expect(await errorCode(stale)).toBe("WRONG_CODE");
		// Neither is a passkey the account does not have.
		const foreign = await confirmWithPasskey(
			call,
			phone,
			new SoftPasskey(authEnv.origin)
		);
		expect(await errorCode(foreign)).toBe("WRONG_CODE");
		// Nor one made for another site.
		const elsewhere = new SoftPasskey("https://titan.example");
		await expect(addSoftPasskey(call, admin, elsewhere)).rejects.toThrow(
			"WRONG_CODE"
		);

		// One passkey belongs to one account.
		const other = await makeUser("mod");
		await expect(addSoftPasskey(call, other, passkey)).rejects.toThrow(
			"PASSKEY_TAKEN"
		);
	});

	test("removing the last method always asks and closes staff tools", async () => {
		const admin = await makeUser("admin");
		const { recoveryCodes } = await setUpApp(call, admin);
		const passkey = new SoftPasskey(authEnv.origin);
		const { recoveryCodes: again, status } = await addSoftPasskey(
			call,
			admin,
			passkey
		);
		expect(again).toBeNull();

		// One of two: the check from the setup is enough.
		const one = await call(
			"DELETE",
			`${API}/passkeys/${status.passkeys[0]?.id}`,
			{ user: admin }
		);
		expect(one.status).toBe(200);
		expect(await adminOpen(admin)).toBe(true);

		const last = await call("DELETE", `${API}/app`, { user: admin });
		expect(last.status).toBe(403);
		expect(await errorCode(last)).toBe("TWO_STEP_REQUIRED");
		await confirm(
			admin,
			"recovery",
			recoveryCodes[0] ?? "",
			`DELETE ${API}/app`
		);
		const gone = await call("DELETE", `${API}/app`, { user: admin });
		expect(gone.status).toBe(200);
		expect(((await gone.json()) as TwoStepChanged).status).toMatchObject({
			app: null,
			recovery: null,
			state: "setup",
		});
		expect(await adminOpen(admin)).toBe(false);
	});
});

describe("codes", () => {
	test("a used code never works twice", async () => {
		const mod = await makeUser("mod");
		const { recoveryCodes, secret } = await setUpApp(call, mod);
		// The code that finished the setup counts as used.
		const code = appCode(secret, 1);
		expect((await confirm(mod, "app", code)).status).toBe(200);
		expect(await errorCode(await confirm(mod, "app", code))).toBe("WRONG_CODE");

		const typed = (recoveryCodes[0] ?? "").toLowerCase().replace("-", " ");
		const used = await confirm(mod, "recovery", typed);
		expect(((await used.json()) as { recoveryLeft: number }).recoveryLeft).toBe(
			9
		);
		expect(await errorCode(await confirm(mod, "recovery", typed))).toBe(
			"WRONG_CODE"
		);

		const fresh = await call("POST", `${API}/recovery-codes`, { user: mod });
		const { recoveryCodes: next } = (await fresh.json()) as TwoStepChanged;
		expect(next).toHaveLength(10);
		expect(
			await errorCode(await confirm(mod, "recovery", recoveryCodes[1] ?? ""))
		).toBe("WRONG_CODE");
		expect((await confirm(mod, "recovery", next?.[0] ?? "")).status).toBe(200);
	});

	test("a repeated request never gets the codes again", async () => {
		const mod = await makeUser("mod");
		await setUpApp(call, mod);
		const key = crypto.randomUUID();
		const make = () =>
			call("POST", `${API}/recovery-codes`, { key, user: mod });
		const first = await make();
		expect(first.status).toBe(200);
		const { recoveryCodes } = (await first.json()) as TwoStepChanged;
		const again = await make();
		expect(again.status).toBe(409);
		expect(await errorCode(again)).toBe("IDEMPOTENT_REPLAY_UNAVAILABLE");
		const stored = JSON.stringify(
			await IdempotencyRecordModel.find({ key }).lean()
		);
		expect(recoveryCodes?.some((code) => stored.includes(code))).toBe(false);
		// The first set still works: nothing ran twice.
		expect(
			(await confirm(mod, "recovery", recoveryCodes?.[0] ?? "")).status
		).toBe(200);
	});

	test("five wrong codes pause the codes, a passkey still works", async () => {
		const admin = await makeUser("admin");
		const { recoveryCodes } = await setUpApp(call, admin);
		const passkey = new SoftPasskey(authEnv.origin);
		await addSoftPasskey(call, admin, passkey);
		// Sent at the same moment: every one of them is counted.
		const tries = await Promise.all(
			Array.from({ length: 8 }, () =>
				confirm(admin, "recovery", "AAAAA-AAAAA").then(errorCode)
			)
		);
		expect(tries.filter((code) => code === "WRONG_CODE")).toHaveLength(5);
		expect(tries.filter((code) => code === "TWO_STEP_LOCKED")).toHaveLength(3);
		// A right code does not help while they are paused.
		const right = await confirm(admin, "recovery", recoveryCodes[0] ?? "");
		expect(right.status).toBe(429);
		expect(await errorCode(right)).toBe("TWO_STEP_LOCKED");

		expect((await confirmWithPasskey(call, admin, passkey)).status).toBe(200);
		expect(
			(await confirm(admin, "recovery", recoveryCodes[0] ?? "")).status
		).toBe(200);

		// A pause that ran out starts a new count.
		await TwoStepModel.updateOne(
			{ userId: admin.id },
			{ $set: { failures: 5, lockedUntil: new Date(Date.now() - 1000) } }
		);
		expect(
			await errorCode(await confirm(admin, "recovery", "AAAAA-AAAAA"))
		).toBe("WRONG_CODE");
		const row = await TwoStepModel.findOne({ userId: admin.id }).lean();
		expect(row).toMatchObject({ failures: 1, lockedUntil: null });
	});
});

describe("lost device", () => {
	test("an owner resets somebody else, who is signed out everywhere", async () => {
		const owner = await makeUser("root");
		const { recoveryCodes } = await setUpApp(call, owner);
		const mod = await makeUser("mod");
		await setUpApp(call, mod);

		const asked = await reset(owner, mod);
		expect(await errorCode(asked)).toBe("TWO_STEP_REQUIRED");
		const action = `POST /api/admin/staff/${mod.id}/two-step/reset`;
		await confirm(owner, "recovery", recoveryCodes[0] ?? "", action);
		const done = await reset(owner, mod);
		expect(done.status).toBe(200);
		expect(await done.json()).toEqual({ ok: true, sessions: 1 });

		expect((await call("GET", API, { user: mod })).status).toBe(401);
		const back = { ...mod, cookie: await mintSessionCookie(authEnv, mod.id) };
		expect(await statusOf(back)).toMatchObject({
			app: null,
			recovery: null,
			state: "setup",
		});
	});

	test("not themselves, not another owner, not an admin's job", async () => {
		const owner = await makeUser("root");
		const { recoveryCodes } = await setUpApp(call, owner);
		const other = await makeUser("root");
		const attempt = async (target: Person, code: string) => {
			const action = `POST /api/admin/staff/${target.id}/two-step/reset`;
			await confirm(owner, "recovery", code, action);
			return await errorCode(await reset(owner, target));
		};
		expect(await attempt(owner, recoveryCodes[0] ?? "")).toBe(
			"CANNOT_MODIFY_SELF"
		);
		expect(await attempt(other, recoveryCodes[1] ?? "")).toBe(
			"OWNER_RESET_ON_SERVER"
		);
		const admin = await makeUser("admin");
		await setUpApp(call, admin);
		expect(await errorCode(await reset(admin, other))).toBe("FORBIDDEN");
	});

	test("the server script brings the only owner back in", async () => {
		const owner = await makeUser("root");
		await setUpApp(call, owner);
		await expect(resetOnServer("123", "lost phone")).rejects.toThrow(
			"SteamID64"
		);
		const { sessions } = await resetOnServer(owner.steamId, "lost phone");
		expect(sessions).toBe(1);
		expect((await call("GET", API, { user: owner })).status).toBe(401);

		// Signs in with Steam again and sets up a new one: in.
		const back = {
			...owner,
			cookie: await mintSessionCookie(authEnv, owner.id),
		};
		expect(await adminOpen(back)).toBe(false);
		await setUpApp(call, back);
		expect(await adminOpen(back)).toBe(true);
	});
});

describe("switching it on", () => {
	test("notice once, today's staff only, a reset ends it, off again", async () => {
		await switchRuleOff();
		const [mod, admin] = [await makeUser("mod"), await makeUser("admin")];
		const { enforceAt } = await startNotice({ days: 3 });
		expect(enforceAt.getTime()).toBeGreaterThan(Date.now() + 2 * 86_400_000);
		await expect(startNotice()).rejects.toThrow("on already");
		expect((await statusOf(mod)).state).toBe("notice");
		expect(await adminOpen(mod)).toBe(true);

		const late = await makeUser("mod");
		expect((await statusOf(late)).state).toBe("setup");

		await resetOnServer(admin.steamId, "lost phone");
		const back = {
			...admin,
			cookie: await mintSessionCookie(authEnv, admin.id),
		};
		expect((await statusOf(back)).state).toBe("setup");

		await setEnforceAt(new Date());
		expect(await adminOpen(mod)).toBe(false);
		expect((await rolloutStatus()).noticeFor).toBeGreaterThan(1);

		expect(await switchOff()).toBe(true);
		expect(await switchOff()).toBe(false);
		expect(await adminOpen(mod)).toBe(true);
		await expect(setEnforceAt(new Date())).rejects.toThrow("not on");
	});
});
