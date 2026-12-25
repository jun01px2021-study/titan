// Staff access over HTTP (#498): who reads and who changes it, that every
// route of a feature follows what is saved and no other route does, what can't
// be handed out, the staff log and its undo, and what the account sees.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { PATCH_NOTES_ARCHIVED } from "@hype/contracts/release-notes";
import {
	type SavedStaffAccess,
	STAFF_ACCESS,
	STAFF_ACCESS_KEYS,
	type StaffAccessRole,
	type StaffAccessView,
	type StaffAction,
} from "@hype/contracts/staff-access";
import { sleep } from "bun";

import type { TestUser } from "../../testing/staff-content-harness";

// Factions are held off by default (lib/feature-gate.ts) and would answer 404
// before their role check; on here, so that check is tested too.
process.env.FACTIONS_API_ENABLED = "true";
const {
	app,
	call,
	codeOf,
	db,
	getJson,
	logged,
	makeUser,
	setUpCast,
	tearDown,
} = await import("../../testing/staff-content-harness");
const { enableAllFlags } = await import("../../authz/surface");
const { collectOperations } = await import("../../lib/openapi");
const { clearStaffAccessCache, STAFF_ACCESS_CACHE_MS } = await import(
	"../../services/core/staff-access"
);

const { ServerLogModel, StaffAccessModel, UserModel } = db;
const ACCESS = "/api/admin/access";
const PARAM = /:(\w+)(\{[^}]*\})?\??/g;
const SAME_AS_BEFORE = /same as before/;
const HELPERS_TO_ADMIN =
	/changed the lowest role for Helpers from moderator to admin reason: names inside/;
const DISCORD_TO_MODERATOR =
	/for Discord announcements from owner to moderator/;
const NUMBER_PARAM = /0-9|\\d/;
/** Parts of the API that must never belong to a feature. */
const SENSITIVE =
	/^\/api\/(?:admin\/)?(?:access|balance|commerce|email|feeds|flags|logs|money|partner-servers|payments|payouts|staff|withdrawals)(?:\/|$)|\/config|\/secrets?|\/tokens?/;

let admin: TestUser;
let alice: TestUser;
let mod: TestUser;
let root: TestUser;

beforeAll(async () => {
	({ admin, alice, mod, root } = await setUpCast());
	// Every staff route shows its guard, also behind a switch that is off.
	await enableAllFlags();
	await StaffAccessModel.createCollection();
}, 60_000);

afterAll(tearDown, 60_000);

/** What is in the database, as another API process would have saved it. */
async function store(saved: SavedStaffAccess) {
	await StaffAccessModel.deleteMany({});
	await StaffAccessModel.insertMany(
		Object.entries(saved).map(([key, role]) => ({ key, role }))
	);
}

/** The same, read at once. */
async function given(saved: SavedStaffAccess) {
	await store(saved);
	clearStaffAccessCache();
}

beforeEach(() => given({}));

const everyFeature = (role: StaffAccessRole): SavedStaffAccess =>
	Object.fromEntries(STAFF_ACCESS_KEYS.map((key) => [key, role]));

const save = (
	user: TestUser | null,
	key: string,
	role: string,
	reason = "less work for admins"
) => call("PUT", `${ACCESS}/${key}`, user, { reason, role });

const view = (user = root) => getJson<StaffAccessView>(ACCESS, user);

const savedRole = async (key: string) =>
	(await StaffAccessModel.findOne({ key }).lean())?.role;

/** Whether a staff route turns `user` away, asked with nothing useful in it. */
async function turnsAway({ id }: StaffAction, user: TestUser | null) {
	const [method = "", path = ""] = id.split(" ");
	const url = path.replace(PARAM, (_all, _name, pattern?: string) =>
		pattern && NUMBER_PARAM.test(pattern) ? "1" : "0123456789abcdef01234567"
	);
	const res = await call(method, url, user, method === "GET" ? undefined : {});
	return (
		res.status === 401 ||
		// This one comes from the handler, after the role check (#1421).
		(res.status === 403 && (await codeOf(res)) !== PATCH_NOTES_ARCHIVED)
	);
}

/** The routes among `actions` that do not do what `refused` says. */
async function wrong(
	actions: StaffAction[],
	user: TestUser | null,
	refused: (action: StaffAction) => boolean
): Promise<string[]> {
	const found: string[] = [];
	for (const action of actions) {
		// biome-ignore lint/performance/noAwaitInLoops: one route at a time (writes, rate limits)
		if ((await turnsAway(action, user)) !== refused(action)) {
			found.push(action.id);
		}
	}
	return found;
}

const featureActions = async () =>
	(await view()).features.flatMap(({ actions }) => actions);

describe("who may read and change it", () => {
	test("staff read it, players do not", async () => {
		expect((await call("GET", ACCESS, null)).status).toBe(401);
		expect((await call("GET", ACCESS, alice)).status).toBe(403);
		for (const user of [mod, admin, root]) {
			// biome-ignore lint/performance/noAwaitInLoops: three reads
			expect((await call("GET", ACCESS, user)).status).toBe(200);
		}
	});

	test("only an owner changes it", async () => {
		expect((await save(null, "gallery", "admin")).status).toBe(401);
		for (const user of [alice, mod, admin]) {
			// biome-ignore lint/performance/noAwaitInLoops: one save at a time
			expect((await save(user, "gallery", "admin")).status).toBe(403);
		}
		expect(await StaffAccessModel.countDocuments()).toBe(0);
		const res = await save(root, "gallery", "admin");
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ key: "gallery", role: "admin" });
		expect(await savedRole("gallery")).toBe("admin");
	});

	test("with every feature given to moderators, changing access stays with the owner", async () => {
		await given(everyFeature("mod"));
		expect((await save(mod, "gallery", "admin")).status).toBe(403);
		expect((await save(admin, "gallery", "admin")).status).toBe(403);
	});
});

describe("every guarded route follows it", () => {
	test("nothing saved: the built-in roles", async () => {
		const actions = await featureActions();
		expect(await wrong(actions, null, () => true)).toEqual([]);
		expect(await wrong(actions, alice, () => true)).toEqual([]);
		expect(await wrong(actions, mod, ({ role }) => role !== "mod")).toEqual([]);
		expect(await wrong(actions, admin, () => false)).toEqual([]);
	}, 60_000);

	test("given to moderators: they pass, players still do not", async () => {
		await given(everyFeature("mod"));
		const actions = await featureActions();
		expect(await wrong(actions, mod, () => false)).toEqual([]);
		expect(await wrong(actions, alice, () => true)).toEqual([]);
	}, 60_000);

	test("kept for owners: moderators and admins are out, an owner never is", async () => {
		await given(everyFeature("root"));
		const actions = await featureActions();
		expect(await wrong(actions, mod, () => true)).toEqual([]);
		expect(await wrong(actions, admin, () => true)).toEqual([]);
		expect(await wrong(actions, root, () => false)).toEqual([]);
		expect((await save(root, "gallery", "mod")).status).toBe(200);
	}, 60_000);

	test("no other staff route opens with it", async () => {
		await given(everyFeature("mod"));
		const { fixed } = await view();
		const closed = fixed
			.flatMap(({ actions }) => actions)
			.filter(({ role }) => role !== "mod");
		expect(closed.length).toBeGreaterThan(100);
		expect(await wrong(closed, mod, () => true)).toEqual([]);
	}, 180_000);

	test("a save counts at once here, and soon after on other processes", async () => {
		const quotes = () => call("GET", "/api/admin/daily-quotes", mod);
		expect((await quotes()).status).toBe(200);
		expect((await save(root, "dailyQuotes", "admin")).status).toBe(200);
		expect((await quotes()).status).toBe(403);
		// Now one this process does not hear about.
		await store({});
		expect((await quotes()).status).toBe(403);
		await sleep(STAFF_ACCESS_CACHE_MS + 100);
		expect((await quotes()).status).toBe(200);
	}, 20_000);
});

describe("what can't be handed out", () => {
	test("anything that is not on the list, and a role below staff", async () => {
		for (const key of ["access", "staff", "payments", "flags", "toString"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one save at a time
			expect((await save(root, key, "mod")).status).toBe(400);
		}
		expect((await save(root, "gallery", "user")).status).toBe(400);
		expect((await save(root, "gallery", "admin", "")).status).toBe(400);
		expect(await StaffAccessModel.countDocuments()).toBe(0);
	});

	test("access, staff roles, money and keys belong to no feature", async () => {
		const paths = (await featureActions()).map(({ id }) => id.split(" ")[1]);
		expect(paths.filter((path) => SENSITIVE.test(path ?? ""))).toEqual([]);
		const { fixed } = await view();
		const roles = new Map(
			fixed.flatMap(({ actions }) =>
				actions.map(({ id, role }): [string, string] => [id, role])
			)
		);
		expect(roles.get(`GET ${ACCESS}`)).toBe("mod");
		expect(roles.get(`PUT ${ACCESS}/:key`)).toBe("root");
	});
});

describe("the page's list", () => {
	test("is the staff routes of the API, each one once", async () => {
		const { features, fixed } = await view();
		const listed = [...features, ...fixed]
			.flatMap(({ actions }) => actions.map(({ id }) => id))
			.sort();
		const guarded = [...collectOperations(app, true)]
			.filter(
				([, { auth }]) =>
					auth?.schemes.includes("session") &&
					["admin", "mod", "root"].includes(auth.role)
			)
			.map(([id]) => id)
			.sort();
		expect(listed).toEqual(guarded);
	});

	test("shows the role in force and the built-in one", async () => {
		await given({ gallery: "root" });
		const { features } = await view(mod);
		expect(features.map(({ key }) => key)).toEqual(STAFF_ACCESS_KEYS);
		for (const row of features) {
			const role =
				row.key === "gallery" ? "root" : (STAFF_ACCESS[row.key].role as string);
			expect(row.actions.length).toBeGreaterThan(0);
			expect(row.default).toBe(STAFF_ACCESS[row.key].role);
			expect(row.role as string).toBe(role);
			expect(row.actions.every((action) => action.role === role)).toBe(true);
		}
	});
});

describe("staff log and undo", () => {
	const entryOf = async (key: string) => {
		const log = await ServerLogModel.findOne({ target: `access:${key}` }).sort({
			createdAt: -1,
		});
		return String(log?._id);
	};
	const undo = (user: TestUser, id: string) =>
		call("POST", `/api/admin/logs/${id}/undo`, user, { reason: "too soon" });
	const undoShown = async (user: TestUser, id: string) =>
		(
			await getJson<{ items: { id: string; undo?: { state: string } }[] }>(
				"/api/admin/logs?limit=100",
				user
			)
		).items.find((row) => row.id === id)?.undo?.state;

	test("a change is one line with the old role, the new one and the reason", async () => {
		expect((await save(root, "helpers", "admin", "names inside")).status).toBe(
			200
		);
		expect(await logged(root, HELPERS_TO_ADMIN)).toBe(1);
	});

	test("the role it already has is refused and not logged", async () => {
		const res = await save(root, "updates", "mod", "same as before");
		expect(res.status).toBe(409);
		expect(await codeOf(res)).toBe("NO_CHANGE");
		expect(await logged(root, SAME_AS_BEFORE)).toBe(0);
	});

	test("an owner takes it back, nobody else", async () => {
		expect((await save(root, "discord", "root")).status).toBe(200);
		const entry = await entryOf("discord");
		expect(await undoShown(admin, entry)).toBeUndefined();
		expect(await undoShown(root, entry)).toBe("ready");
		expect((await undo(mod, entry)).status).toBe(403);
		expect((await undo(admin, entry)).status).toBe(403);
		expect(await savedRole("discord")).toBe("root");
		expect((await undo(root, entry)).status).toBe(200);
		expect(await savedRole("discord")).toBe("mod");
		expect(await logged(root, DISCORD_TO_MODERATOR)).toBe(1);
	});

	test("an admin can't take back the change of someone who was an owner", async () => {
		const former = await makeUser("root");
		expect((await save(former, "seasonalEvents", "root")).status).toBe(200);
		await UserModel.updateOne({ _id: former.id }, { $set: { role: "admin" } });
		const entry = await entryOf("seasonalEvents");
		expect(await undoShown(admin, entry)).toBeUndefined();
		expect((await undo(admin, entry)).status).toBe(403);
		expect((await undo(former, entry)).status).toBe(403);
		expect((await save(former, "seasonalEvents", "mod")).status).toBe(403);
		expect(await savedRole("seasonalEvents")).toBe("root");
	});
});

describe("the signed-in account", () => {
	const accessOf = async (user: TestUser) =>
		(await getJson<{ staffAccess?: SavedStaffAccess }>("/api/core/me", user))
			.staffAccess;

	test("staff get what was changed, players never do", async () => {
		expect(await accessOf(mod)).toBeUndefined();
		await given({ gallery: "admin" });
		expect(await accessOf(mod)).toEqual({ gallery: "admin" });
		expect(await accessOf(alice)).toBeUndefined();
	});
});
