// What staff do with the maps sponsors uploaded (titantf/titan#672): who may
// decide, approving (once, through the way of every map staff add), refusing
// with a reason, and the download. The owner's side: ../sponsored-maps.test.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import type { SponsoredMapReview } from "@hype/contracts/sponsored-map-uploads";

import { fakeBsp } from "../../../services/servers/map-adds/fakes.testing";
import {
	admin,
	check,
	endSponsor,
	FILE,
	freshMaps,
	listed,
	MAP,
	mod,
	REVIEWS,
	refusalOf,
	reviews,
	rollOut,
	SIZE,
	sendPart,
	sponsoredServer,
	started,
	submit,
	waiting,
	withdraw,
} from "../sponsored-maps.testing";
import {
	connect,
	db,
	disconnect,
	logMessages,
	PLAYER_ID,
	PLAYER_STEAM,
	STAFF_STEAM,
	send,
} from "./maps-commands.testing";

const { GameServerModel, MapAddModel, NotificationModel, RoleGrantModel } = db;

const KEY = `tf/maps/${MAP}.bsp.bz2`;
const NOT_WAITING = { code: "SPONSORED_MAP_NOT_WAITING", status: 409 };

let fake: Awaited<ReturnType<typeof freshMaps>>;

beforeAll(connect, 60_000);
beforeEach(async () => {
	fake = await freshMaps();
});
afterAll(disconnect);

const approve = (id: string, places: object = {}, app = admin) =>
	send(app, "POST", `${REVIEWS}/${id}/approve`, places);
const refuse = (id: string, reason: string, app = admin) =>
	send(app, "POST", `${REVIEWS}/${id}/refuse`, { reason });
const download = (id: string, app = admin, file = FILE) =>
	send(app, "GET", `${REVIEWS}/${id}/files/${file}`);

const told = async () =>
	(
		await NotificationModel.find({ type: "servers.sponsored-map" })
			.sort({ _id: 1 })
			.lean()
	).map(({ message, recipientId, title }) => ({
		message,
		recipientId: String(recipientId),
		title,
	}));

describe("who decides", () => {
	test("mods look; approving, refusing and the files are for admins", async () => {
		const serverId = await sponsoredServer();
		const id = await waiting(serverId);
		expect(await reviews(mod)).toMatchObject([
			{
				id,
				map: MAP,
				server: { id: serverId },
				state: "waiting",
				uploadedBy: {
					name: "Requester",
					role: "owner",
					steamId: PLAYER_STEAM,
				},
			},
		]);
		expect((await approve(id, {}, mod)).status).toBe(403);
		expect((await refuse(id, "Not for our servers", mod)).status).toBe(403);
		expect((await download(id, mod)).status).toBe(403);
	});

	test("an admin of other servers cannot decide on this one", async () => {
		const serverId = await sponsoredServer();
		const id = await waiting(serverId);
		const other = await GameServerModel.create({
			address: "203.0.113.99:27015",
			region: "SEA",
		});
		await RoleGrantModel.create({
			flags: "b",
			nickname: "Staff",
			servers: [String(other._id)],
			steamId: STAFF_STEAM,
		});
		const OUTSIDE = { code: "OUTSIDE_STAFF_SCOPE", status: 403 };
		expect(await refusalOf(await approve(id))).toEqual(OUTSIDE);
		expect(await refusalOf(await refuse(id, "Not here"))).toEqual(OUTSIDE);
		expect(await refusalOf(await download(id))).toEqual(OUTSIDE);
		expect((await listed(serverId)).items[0]?.state).toBe("waiting");
	});

	test("an upload that is not handed in is not for staff", async () => {
		const serverId = await sponsoredServer();
		const { id } = await started(serverId);
		await sendPart(serverId, id);
		expect(await reviews()).toEqual([]);
		// biome-ignore lint/performance/noAwaitInLoops: sequential sweep
		for (const res of [await approve(id), await download(id)]) {
			expect(await refusalOf(res)).toEqual({ code: "NOT_FOUND", status: 404 });
		}
		await submit(serverId, id);
		expect(await refusalOf(await approve(id))).toEqual(NOT_WAITING);
	});
});

describe("approving", () => {
	test("adds the map once, and the owner follows it", async () => {
		const serverId = await sponsoredServer();
		const id = await waiting(serverId);
		const answers = await Promise.all([approve(id), approve(id)]);
		expect(answers.map((res) => res.status).sort()).toEqual([200, 409]);
		expect(await refusalOf(await refuse(id, "Too late"))).toEqual(NOT_WAITING);
		expect(await MapAddModel.find({}).lean()).toMatchObject([
			{ map: MAP, open: true, source: "upload" },
		]);
		expect(String((await MapAddModel.findOne({}).lean())?._id)).toBe(id);
		expect((await listed(serverId)).items[0]).toMatchObject({
			rollout: "adding",
			state: "approved",
		});
		expect((await withdraw(serverId, id)).status).toBe(409);

		expect(await rollOut()).toMatchObject({ finished: 1 });
		await rollOut();
		expect([...fake.fastdl.keys()]).toEqual([KEY]);
		// The server is off in this test: it gets the map when it plays it.
		expect((await listed(serverId)).items[0]?.rollout).toBe("later");

		expect(await told()).toEqual([
			{
				message: `${MAP} is on its way to your server.`,
				recipientId: String(PLAYER_ID),
				title: "Your map was approved",
			},
		]);
		expect(
			(await logMessages()).filter((line) =>
				line.includes(`approves map ${MAP} of Requester for 1 server`)
			)
		).toHaveLength(1);
	});

	test("only the bytes that were checked go out", async () => {
		const serverId = await sponsoredServer();
		const id = await waiting(serverId);
		expect((await approve(id)).status).toBe(200);
		const [key] = [...fake.parts.keys()];
		fake.parts.set(key ?? "", fakeBsp(9));
		await rollOut();
		expect(fake.fastdl.size).toBe(0);
		expect((await listed(serverId)).items[0]?.rollout).toBe("stuck");
	});

	test("not for an owner whose sponsorship ended, nor a name taken since", async () => {
		const serverId = await sponsoredServer();
		const id = await waiting(serverId);
		fake.fastdl.set(KEY, "ab");
		expect(await refusalOf(await approve(id))).toEqual({
			code: "MAP_NAME_TAKEN",
			status: 409,
		});
		fake.fastdl.delete(KEY);
		await endSponsor(serverId);
		expect(await refusalOf(await approve(id))).toEqual({
			code: "SPONSOR_ENDED",
			status: 409,
		});
		expect(await MapAddModel.countDocuments({})).toBe(0);
		expect((await refuse(id, "The sponsorship ended")).status).toBe(200);
	});
});

describe("refusing", () => {
	test("needs a reason, which the owner reads; the files go", async () => {
		const serverId = await sponsoredServer();
		const id = await waiting(serverId);
		expect((await refuse(id, "  ")).status).toBe(400);
		const reason = "Missing textures at the first point";
		const res = await refuse(id, reason);
		expect((await res.json()) as SponsoredMapReview).toMatchObject({
			decidedBy: "Staff",
			reason,
			state: "refused",
		});
		expect((await listed(serverId)).items[0]).toMatchObject({
			reason,
			rollout: null,
			state: "refused",
		});
		expect(await told()).toMatchObject([
			{ message: `${MAP}: ${reason}`, title: "Your map was refused" },
		]);
		expect((await logMessages()).at(-1)).toContain(
			`refuses map ${MAP} of Requester: ${reason}`
		);
		expect(fake.parts.size).toBe(0);
		expect(await refusalOf(await approve(id))).toEqual(NOT_WAITING);
		expect(await refusalOf(await download(id))).toEqual(NOT_WAITING);
		// The name is free for a better version.
		await started(serverId);
	});
});

describe("the files", () => {
	test("come as a download that no browser opens, and leave a log row", async () => {
		const serverId = await sponsoredServer();
		const id = await waiting(serverId);
		const res = await download(id);
		expect(res.status).toBe(200);
		expect({
			cache: res.headers.get("cache-control"),
			disposition: res.headers.get("content-disposition"),
			nosniff: res.headers.get("x-content-type-options"),
			type: res.headers.get("content-type"),
		}).toEqual({
			cache: "no-store",
			disposition: `attachment; filename="${FILE}"`,
			nosniff: "nosniff",
			type: "application/octet-stream",
		});
		const bytes = new Uint8Array(await res.arrayBuffer());
		expect(bytes).toHaveLength(SIZE);
		expect(bytes).toEqual(fakeBsp());
		expect((await logMessages()).at(-1)).toContain(
			`downloads ${FILE}, uploaded by Requester`
		);
		expect((await download(id, admin, "other.bsp")).status).toBe(404);
	});

	test("the check of a second run changes nothing", async () => {
		const serverId = await sponsoredServer();
		const id = await waiting(serverId);
		expect(await check()).toEqual({ refused: 0, waiting: 0 });
		expect(await reviews()).toMatchObject([{ id, state: "waiting" }]);
	});
});
