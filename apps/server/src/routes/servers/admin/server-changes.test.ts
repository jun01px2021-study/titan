// Undo of which servers have a map pool or a template (titantf/titan#690):
// over HTTP, through the staff log. Each server goes back to what it had, all
// of them or none, and never over a change somebody made since.
import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import type { ServerChange } from "@hype/contracts/staff-server-changes";

import {
	call,
	codeOf,
	db,
	getJson,
	logged,
	newId,
	setUpCast,
	type TestUser,
	tearDown,
} from "../../../testing/staff-content-harness";

const {
	GameServerModel,
	MapPoolModel,
	MapPoolServerModel,
	RoleGrantModel,
	ServerTemplateModel,
} = db;
const ADMIN = "/api/servers/admin";

let admin: TestUser;
let alice: TestUser;
let mod: TestUser;
let root: TestUser;

beforeAll(async () => {
	({ admin, alice, mod, root } = await setUpCast());
}, 60_000);
beforeEach(async () => {
	await Promise.all([
		GameServerModel.deleteMany({}),
		MapPoolModel.deleteMany({}),
		MapPoolServerModel.deleteMany({}),
		RoleGrantModel.deleteMany({}),
		ServerTemplateModel.deleteMany({}),
	]);
});
afterAll(tearDown, 60_000);

let port = 27_015;
async function addServer(): Promise<string> {
	port += 1;
	const { _id } = await GameServerModel.create({
		address: `203.0.113.7:${port}`,
		region: "SEA",
	});
	return String(_id);
}
const addPool = async (name: string) =>
	String((await MapPoolModel.create({ maps: [{ map: "cp_x" }], name }))._id);
const addTemplate = async (name: string) =>
	String((await ServerTemplateModel.create({ name }))._id);

type Of = "map-pools" | "templates";

async function assign(
	of: Of,
	id: string,
	serverIds: string[],
	by: TestUser = admin
) {
	const res = await call("PUT", `${ADMIN}/${of}/${id}/servers`, by, {
		serverIds,
	});
	expect(res.status).toBe(200);
}
const changesOf = async (of: Of, id: string, by: TestUser = admin) =>
	(
		await getJson<{ items: ServerChange[] }>(
			`${ADMIN}/${of}/${id}/server-changes`,
			by
		)
	).items;
const newest = async (of: Of, id: string): Promise<ServerChange> => {
	const [change] = await changesOf(of, id);
	if (!change) {
		throw new Error("no change is listed");
	}
	return change;
};
const undo = (user: TestUser | null, id: string) =>
	call("POST", `/api/admin/logs/${id}/undo`, user, { reason: "wrong server" });
async function refused(res: Response, status: number, code: string) {
	expect(`${res.status} ${await codeOf(res)}`).toBe(`${status} ${code}`);
}

const poolNow = async (serverId: string) => {
	const link = await MapPoolServerModel.findOne({ serverId }).lean();
	return link?.poolId ? String(link.poolId) : null;
};
const templatesNow = async (serverId: string) =>
	(await ServerTemplateModel.find({ serverIds: serverId }).lean()).map(
		({ name }) => name
	);

test("map pool: every server goes back to what it had, and the undo is logged", async () => {
	const [a, b, c] = [await addServer(), await addServer(), await addServer()];
	const [first, second] = [await addPool("First"), await addPool("Second")];
	await assign("map-pools", first, [a]);
	await assign("map-pools", second, [c]);
	// Off its pool, from another pool, and from none: all in one save.
	await assign("map-pools", second, [a, b]);
	const change = await newest("map-pools", second);
	expect(change).toMatchObject({ state: "ready", undoneBy: null });
	expect(change.on).toHaveLength(2);
	expect(change.off).toHaveLength(1);

	expect((await undo(admin, change.id)).status).toBe(200);
	expect(await poolNow(a)).toBe(first);
	expect(await poolNow(b)).toBeNull();
	expect(await poolNow(c)).toBe(second);
	expect(
		await logged(
			admin,
			new RegExp(`map pool Second .*${change.id}.*wrong server`)
		)
	).toBe(1);

	const [redo, old] = await changesOf("map-pools", second);
	expect(old).toMatchObject({ id: change.id, state: "undone" });
	expect(old?.undoneBy).toBeTruthy();
	await refused(await undo(admin, change.id), 409, "ALREADY_UNDONE");

	// The undo is a change like any other: it can be taken back as well.
	expect(redo?.state).toBe("ready");
	expect((await undo(admin, String(redo?.id))).status).toBe(200);
	expect(await poolNow(a)).toBe(second);
	expect(await poolNow(b)).toBe(second);
	expect(await poolNow(c)).toBeNull();
});

test("template: every server goes back to what it had", async () => {
	const [a, b, c] = [await addServer(), await addServer(), await addServer()];
	const [one, two] = [await addTemplate("One"), await addTemplate("Two")];
	await assign("templates", one, [a]);
	await assign("templates", two, [c]);
	await assign("templates", two, [a, b]);
	const change = await newest("templates", two);
	expect(change.state).toBe("ready");
	expect((await undo(admin, change.id)).status).toBe(200);
	expect(await templatesNow(a)).toEqual(["One"]);
	expect(await templatesNow(b)).toEqual([]);
	expect(await templatesNow(c)).toEqual(["Two"]);
});

test("refused for all once one server was changed on another page", async () => {
	const [a, b] = [await addServer(), await addServer()];
	const [first, second] = [await addPool("First"), await addPool("Second")];
	await assign("map-pools", first, [a, b]);
	const { id } = await newest("map-pools", first);
	await assign("map-pools", second, [b]);
	expect((await newest("map-pools", first)).state).toBe("changed");
	await refused(await undo(admin, id), 409, "CHANGED_SINCE");
	expect(await poolNow(a)).toBe(first);
	expect(await poolNow(b)).toBe(second);
	// Refused, so not used up: with the server back it works.
	await undo(admin, (await newest("map-pools", second)).id);
	expect((await undo(admin, id)).status).toBe(200);
	expect(await poolNow(a)).toBeNull();
	expect(await poolNow(b)).toBeNull();
});

test("only the last change; and not when what it had is gone", async () => {
	const [a, b] = [await addServer(), await addServer()];
	const [one, two] = [await addTemplate("One"), await addTemplate("Two")];
	await assign("templates", one, [a]);
	await assign("templates", two, [a]);
	const move = await newest("templates", two);
	await assign("templates", two, [a, b]);
	expect((await changesOf("templates", two)).map(({ state }) => state)).toEqual(
		["ready", "changed"]
	);
	await refused(await undo(admin, move.id), 409, "CHANGED_SINCE");
	expect((await undo(admin, (await newest("templates", two)).id)).status).toBe(
		200
	);

	await assign("templates", one, [a]);
	const back = await newest("templates", one);
	await ServerTemplateModel.deleteOne({ _id: two });
	expect((await newest("templates", one)).state).toBe("changed");
	await refused(await undo(admin, back.id), 409, "CHANGED_SINCE");
	expect(await templatesNow(a)).toEqual(["One"]);
});

test("who may: the same staff as the change itself", async () => {
	const [a, b] = [await addServer(), await addServer()];
	const pool = await addPool("First");
	await assign("map-pools", pool, [a]);
	const { id } = await newest("map-pools", pool);
	expect((await undo(null, id)).status).toBe(401);
	expect((await undo(alice, id)).status).toBe(403);
	expect((await undo(mod, id)).status).toBe(403);
	const path = `${ADMIN}/map-pools/${pool}/server-changes`;
	expect((await call("GET", path, null)).status).toBe(401);
	expect((await call("GET", path, alice)).status).toBe(403);
	expect(await changesOf("map-pools", pool, mod)).toHaveLength(1);
	expect(await changesOf("map-pools", newId())).toEqual([]);

	// Staff limited to another server.
	await RoleGrantModel.create({
		flags: "b",
		nickname: "limited",
		servers: [b],
		steamId: admin.steamId,
	});
	await refused(await undo(admin, id), 403, "OUTSIDE_STAFF_SCOPE");
	expect(await poolNow(a)).toBe(pool);

	// What an owner did is for an owner.
	await assign("map-pools", pool, [], root);
	const owners = await newest("map-pools", pool);
	expect(owners.state).toBe("changed");
	await refused(await undo(admin, owners.id), 403, "FORBIDDEN");
	expect((await undo(root, owners.id)).status).toBe(200);
	expect(await poolNow(a)).toBe(pool);
});
