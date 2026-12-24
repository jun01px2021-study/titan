// The Titan Family Photo (#385): the weekend is added once, its map poll goes
// from eight maps to one, staff can move or cancel it, and the door of the
// server lets the players who answered in first.
//
// Run: bun test src/services/events/family-photo/family-photo.test.ts
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	EventModel,
	EventRegistrationModel,
	FamilyPhotoModel,
	MapPoolModel,
	MapPoolServerModel,
	mongoose,
	ServerLogModel,
	UserModel,
	VoteModel,
	VoteNoticeModel,
	VoteOptionModel,
	VoteResultModel,
} from "@hype/db";
import type {
	EventDoorPlayerResponse,
	EventDoorResponse,
} from "@hype/game-contract";

import type { App } from "../../../app";
import { addressOf, getJson } from "../../game/players-chat/testing";
import { clearGameDb, setupGameTests } from "../../game/testing/setup";
import { createSimServer, type SimServer } from "../../game/testing/sim";
import { ROTATIONS_CACHE } from "../../servers/rotations";
import { clearCache } from "../../stats/cache";
import { DOOR_MINUTES, mayJoin, nextDoor } from "../door";
import {
	cancelFamilyPhoto,
	savePhotoServer,
	staffFamilyPhotos,
	startFamilyPhoto,
} from "./admin";
import { DAY_MS, startOf } from "./dates";
import { tendPolls } from "./poll";
import { drawMaps, nextSize, ranked, roundsLeft } from "./poll-rules";
import { addPhoto, type Id, type PhotoDoc } from "./runs";

setDefaultTimeout(30_000);

const STAFF = { id: new mongoose.Types.ObjectId(), name: "Staff" };
const MINUTE_MS = 60_000;
const MAPS = [
	"cp_badlands",
	"cp_gorge",
	"ctf_2fort",
	"koth_harvest_final",
	"koth_viaduct",
	"pl_badwater",
	"pl_upward",
	"plr_hightower",
	"cp_steel",
	"koth_lakeside_final",
];
/** Three weeks from now, so the poll is still to come. */
const DAY = new Date(Date.now() + 21 * DAY_MS).toISOString().slice(0, 10);
const START = startOf(DAY);

const daysBefore = (days: number) => new Date(START.getTime() - days * DAY_MS);
const minutesIn = (minutes: number) =>
	new Date(START.getTime() + minutes * MINUTE_MS);

let app: App;
let sim: SimServer;
let address: string;

async function photo(): Promise<PhotoDoc> {
	const row = await FamilyPhotoModel.findOne({ day: DAY }).lean<PhotoDoc>();
	if (!row) {
		throw new Error("no family photo weekend");
	}
	return row;
}

const objectId = (id: string): Id => new mongoose.Types.ObjectId(id);

/** Gives the server a pool with these maps, as it last read it. */
async function playMaps(server: SimServer, maps: string[]): Promise<void> {
	const pool = await MapPoolModel.create({
		maps: maps.map((map) => ({ group: "", map })),
		name: `Pool ${server.serverId}`,
	});
	await MapPoolServerModel.create({
		poolId: pool._id,
		readPoolId: pool._id,
		serverId: server.serverId,
	});
	clearCache(ROTATIONS_CACHE);
}

/** `count` players vote for this map in the round that runs. */
async function voteFor(map: string, count: number): Promise<void> {
	const { voteId } = (await photo()).rounds.at(-1) as { voteId: Id };
	const option = await VoteOptionModel.findOne({ text: map, voteId }).lean();
	if (!option) {
		throw new Error(`${map} is not in this round`);
	}
	await VoteResultModel.insertMany(
		Array.from({ length: count }, () => ({
			ballotIndex: 0,
			optionId: option._id,
			userId: new mongoose.Types.ObjectId(),
			voteId,
		}))
	);
}

/** The moment the round that runs is over. */
const roundOver = async () =>
	(await photo()).rounds.at(-1)?.endsAt ?? new Date(0);

const codeOf = async (work: Promise<unknown>): Promise<string> => {
	try {
		await work;
		return "";
	} catch (error) {
		return (error as { code?: string }).code ?? String(error);
	}
};

beforeAll(async () => {
	app = await setupGameTests([
		"Event",
		"EventRegistration",
		"FamilyPhoto",
		"FamilyPhotoSettings",
		"MapPool",
		"MapPoolServer",
		"ServerLog",
		"Vote",
		"VoteNotice",
		"VoteOption",
		"VoteResult",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	clearCache(ROTATIONS_CACHE);
	sim = await createSimServer(app);
	address = await addressOf(sim);
});

describe("the rules of the poll", () => {
	test("eight different maps at most", () => {
		const drawn = drawMaps([...MAPS, ...MAPS]);
		expect(drawn).toHaveLength(8);
		expect(new Set(drawn).size).toBe(8);
		expect(drawMaps(["a", "b", "a"], () => 0)).toEqual(["a", "b"]);
		expect(drawMaps([])).toEqual([]);
	});

	test("eight, four, two, one", () => {
		expect([8, 5, 4, 3, 2].map(nextSize)).toEqual([4, 4, 2, 2, 0]);
		expect([8, 4, 2].map(roundsLeft)).toEqual([3, 2, 1]);
	});

	test("a tie goes to the round before, then to the draw", () => {
		const first = { maps: ["a", "b", "c", "d"], votes: [1, 3, 3, 0] };
		expect(ranked([first])).toEqual(["b", "c", "a", "d"]);
		expect(
			ranked([
				{ maps: ["a", "b"], votes: [1, 2] },
				{ maps: ["a", "b"], votes: [4, 4] },
			])
		).toEqual(["b", "a"]);
		expect(ranked([{ maps: ["a", "b"], votes: [0, 0] }])).toEqual(["a", "b"]);
	});
});

describe("the weekend", () => {
	test("is added once, with six events on the photo server", async () => {
		await savePhotoServer(STAFF, { address });
		const added = await Promise.all([addPhoto(DAY), addPhoto(DAY)]);
		expect(added.filter(Boolean)).toHaveLength(1);
		expect(await addPhoto(DAY)).toBe(false);

		const events = await EventModel.find().sort({ startAt: 1 }).lean();
		expect(events).toHaveLength(6);
		expect(new Set(events.map(({ serverIp }) => serverIp))).toEqual(
			new Set([address])
		);
		expect(events[0]?.startAt).toEqual(START);
		expect(events[0]?.canRegister).toBe(true);
		expect((await photo()).eventIds.map(String)).toEqual(
			events.map(({ _id }) => String(_id))
		);
	});

	test("moves along with the photo server, but not a session staff moved", async () => {
		const other = await addressOf(await createSimServer(app));
		await addPhoto(DAY);
		const [first] = (await photo()).eventIds;
		await EventModel.updateOne({ _id: first }, { serverIp: "1.2.3.4:27015" });

		await savePhotoServer(STAFF, { address });
		expect(await EventModel.countDocuments({ serverIp: address })).toBe(5);
		await savePhotoServer(STAFF, { address: other });
		expect(await EventModel.countDocuments({ serverIp: other })).toBe(5);
		expect(
			await codeOf(savePhotoServer(STAFF, { address: "9.9.9.9:27015" }))
		).toBe("BAD_REQUEST");
	});

	test("staff add one on another date, once and not in the past", async () => {
		const { photos } = await startFamilyPhoto(STAFF, { day: DAY });
		expect(photos).toHaveLength(1);
		expect(photos[0]?.sessions).toHaveLength(6);
		expect(await codeOf(startFamilyPhoto(STAFF, { day: DAY }))).toBe(
			"CONFLICT"
		);
		expect(await codeOf(startFamilyPhoto(STAFF, { day: "2020-12-25" }))).toBe(
			"BAD_REQUEST"
		);
		expect(await ServerLogModel.countDocuments()).toBe(1);
	});

	test("cancelled takes the events and the vote away, for good", async () => {
		await savePhotoServer(STAFF, { address });
		await playMaps(sim, MAPS);
		await addPhoto(DAY);
		await tendPolls(daysBefore(14));

		const { photos } = await cancelFamilyPhoto(STAFF, DAY, "No time this year");
		expect(photos[0]?.cancelled).toBe(true);
		expect(photos[0]?.sessions.every(({ removed }) => removed)).toBe(true);
		expect((await VoteModel.findOne().lean())?.result).toBe("closed");
		expect(await addPhoto(DAY)).toBe(false);
		expect(await tendPolls(await roundOver())).toEqual({
			decided: 0,
			opened: 0,
		});
		expect(await codeOf(cancelFamilyPhoto(STAFF, DAY, "Again"))).toBe(
			"CONFLICT"
		);
		expect(await codeOf(cancelFamilyPhoto(STAFF, "2020-12-25", "None"))).toBe(
			"NOT_FOUND"
		);
	});
});

describe("the map poll", () => {
	test("goes from eight maps to one in three votes", async () => {
		await savePhotoServer(STAFF, { address });
		await playMaps(sim, [...MAPS, "mvm_decoy"]);
		await addPhoto(DAY);
		expect((await staffFamilyPhotos()).maps).toBe(MAPS.length);
		expect(await tendPolls(daysBefore(15))).toEqual({ decided: 0, opened: 0 });

		// Two instances at the same moment open one vote.
		const opened = await Promise.all([
			tendPolls(daysBefore(14)),
			tendPolls(daysBefore(14)),
		]);
		expect(opened[0].opened + opened[1].opened).toBe(1);
		expect(await VoteModel.countDocuments()).toBe(1);
		expect(await VoteNoticeModel.countDocuments()).toBe(1);

		const eight = (await photo()).rounds[0]?.maps ?? [];
		expect(eight).toHaveLength(8);
		expect(eight).not.toContain("mvm_decoy");
		const [, , third, , , , seventh] = eight as [
			string,
			string,
			string,
			string,
			string,
			string,
			string,
		];
		await voteFor(seventh, 3);
		await voteFor(third, 2);
		expect((await tendPolls(daysBefore(13))).opened).toBe(0);

		expect((await tendPolls(await roundOver())).opened).toBe(1);
		const four = (await photo()).rounds[1]?.maps;
		expect(four).toEqual([seventh, third, eight[0], eight[1]] as string[]);

		await voteFor(third, 1);
		expect((await tendPolls(await roundOver())).opened).toBe(1);
		expect((await photo()).rounds[2]?.maps).toEqual([third, seventh]);
		// The last round ends two days before the first photo.
		expect(await roundOver()).toEqual(daysBefore(2));

		// A tie: the round before decides.
		await voteFor(third, 1);
		await voteFor(seventh, 1);
		expect(await tendPolls(await roundOver())).toEqual({
			decided: 1,
			opened: 0,
		});
		expect((await photo()).map).toBe(third);
		expect(await tendPolls(daysBefore(1))).toEqual({ decided: 0, opened: 0 });
		expect(await VoteModel.countDocuments()).toBe(3);
		for (const { description } of await EventModel.find().lean()) {
			expect(description?.split(`**${third}**`)).toHaveLength(2);
		}

		const [view] = (await staffFamilyPhotos()).photos;
		expect(view?.map).toBe(third);
		expect(view?.rounds[0]?.maps[0]).toEqual({ map: seventh, votes: 3 });
	});

	test("needs a server, two maps and three days", async () => {
		await addPhoto(DAY);
		expect((await tendPolls(daysBefore(10))).opened).toBe(0);
		await savePhotoServer(STAFF, { address });
		expect((await tendPolls(daysBefore(10))).opened).toBe(0);
		await playMaps(sim, ["cp_badlands", "mvm_decoy"]);
		expect((await tendPolls(daysBefore(10))).opened).toBe(0);
		await MapPoolModel.updateOne(
			{},
			{ $push: { maps: { group: "", map: "cp_gorge" } } }
		);
		clearCache(ROTATIONS_CACHE);
		expect((await tendPolls(daysBefore(2.5))).opened).toBe(0);
		expect((await tendPolls(daysBefore(10))).opened).toBe(1);
	});
});

describe("the door", () => {
	const PLAYER = "76561198358700201";
	const MOD = "76561198358700202";

	async function answer(response: "maybe" | "no" | "yes"): Promise<void> {
		const [eventId] = (await photo()).eventIds;
		await EventRegistrationModel.create({
			eventId,
			response,
			steamId: PLAYER,
			userId: new mongoose.Types.ObjectId(),
		});
	}

	beforeEach(async () => {
		await savePhotoServer(STAFF, { address });
		await addPhoto(DAY);
	});

	test("lets only players who answered in for the first minutes", async () => {
		const id = objectId(sim.serverId);
		const during = minutesIn(1);
		expect(await mayJoin(id, PLAYER, minutesIn(-1))).toBe(true);
		expect(await mayJoin(id, PLAYER, during)).toBe(false);
		expect(await mayJoin(id, PLAYER, minutesIn(DOOR_MINUTES))).toBe(true);

		await answer("maybe");
		expect(await mayJoin(id, PLAYER, during)).toBe(true);
		// The answer counts for that session only.
		expect(await mayJoin(id, PLAYER, minutesIn(8 * 60 + 1))).toBe(false);

		const other = await createSimServer(app);
		expect(
			await mayJoin(objectId(other.serverId), "76561198358700203", during)
		).toBe(true);
	});

	test("Not going does not count, and staff always get in", async () => {
		await answer("no");
		await UserModel.create({
			email: `${MOD}@steam.invalid`,
			name: "Mod",
			role: "mod",
			steamId: MOD,
		});
		const id = objectId(sim.serverId);
		expect(await mayJoin(id, PLAYER, minutesIn(1))).toBe(false);
		expect(await mayJoin(id, MOD, minutesIn(1))).toBe(true);
	});

	test("the server reads the next one, and none once it is cancelled", async () => {
		const from = START.getTime() / 1000;
		const answered = await getJson<EventDoorResponse>(sim, "/events/door");
		expect(answered).toEqual({
			body: { door: { from, until: from + DOOR_MINUTES * 60 } },
			status: 200,
		});
		const player = await getJson<EventDoorPlayerResponse>(
			sim,
			`/events/door/${PLAYER}`
		);
		expect(player).toEqual({ body: { allowed: true }, status: 200 });

		// After the first session's door, the next session's.
		const later = await nextDoor(
			objectId(sim.serverId),
			minutesIn(DOOR_MINUTES + 1)
		);
		expect(later?.from).toEqual(minutesIn(8 * 60));

		await cancelFamilyPhoto(STAFF, DAY, "No time this year");
		expect(await nextDoor(objectId(sim.serverId))).toBeNull();
	});
});

test("the staff routes refuse everyone else", async () => {
	const send = (path: string, method: string, body?: unknown) =>
		app.request(`/api/admin/family-photo${path}`, {
			body: body ? JSON.stringify(body) : undefined,
			headers: body ? { "content-type": "application/json" } : undefined,
			method,
		});
	const answers = await Promise.all([
		send("", "GET"),
		send("", "POST", { day: DAY }),
		send("/server", "PUT", { address: "" }),
		send(`/${DAY}/cancel`, "POST", { reason: "No reason" }),
	]);
	for (const { status } of answers) {
		expect(status).toBeGreaterThanOrEqual(400);
		expect(status).toBeLessThanOrEqual(403);
	}
	expect(await FamilyPhotoModel.countDocuments()).toBe(0);
});
