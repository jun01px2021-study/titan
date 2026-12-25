// An accepted Trail or Emote reaches players like a sound does (#1630), with
// two files made from its picture: a material and a texture. Buckets are in
// memory; the rest is the real app and database.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { randomBytes } from "node:crypto";

import type { WorkshopPublishView } from "@hype/contracts/workshop-publish";
import { Image } from "bun";

import { png } from "../../services/page-background/testing/pictures";
import {
	type Cast,
	call,
	db,
	setUpCast,
	tearDown,
} from "../../testing/staff-items-harness";
import { settleByVote } from "../../testing/staff-vote";
import {
	ALL_DONE,
	encode,
	memoryBucket,
	type Stored,
} from "../../testing/workshop-publish-fakes";

// After the harness has set the test environment.
const { contentUrl } = await import("../../services/content/manifest");
const { publishPack } = await import("../../services/content/store");
const { setMediaBucket } = await import("../../services/media/storage");
const { takeOutOfGame } = await import("../../services/media/workshop-use");
const { runWorkshopPublishes } = await import(
	"../../services/workshop/publish/run"
);
const { setPublishTargets } = await import(
	"../../services/workshop/publish/targets"
);

const PACK_BASE = "https://cdn.example.com/content/core";
const PRICE = 9900;
const OLD = "sound/old.mp3";

const fastdl: Stored = new Map();
const launcher: Stored = new Map();
const pictures = new Map<string, Uint8Array<ArrayBuffer>>();

let cast: Cast;

const runJob = () =>
	runWorkshopPublishes({
		alert: () => Promise.resolve(),
		log: () => undefined,
		signal: new AbortController().signal,
	});

const FOLDER = {
	Emote: "materials/Titan2/Content/Items/emote/",
	Trail: "materials/Titan2/Content/Items/trail/",
} as const;

const KIND = { Badge: "badge", Emote: "emote", Trail: "trail" } as const;

/** A pending item with its picture, as the Item Designer sends it. */
async function drawn(itemType: "Badge" | "Emote" | "Trail") {
	const picture = randomBytes(16).toString("hex");
	const key = `uploads/${picture}.webp`;
	pictures.set(
		key,
		new Uint8Array(await new Image(png(256, 256)).webp().bytes())
	);
	await db.MediaUploadModel.create({
		animated: false,
		bytes: 1000,
		height: 256,
		key,
		type: "image/webp",
		userId: cast.member.id,
		width: 256,
	});
	const name = `ws_quokka_${picture.slice(-6)}`;
	const path = itemType === "Badge" ? "" : `${FOLDER[itemType]}${name}.vmt`;
	const doc = await db.WorkshopSubmissionModel.create({
		itemDescription: "A small quokka.",
		itemFunction: { Badge: "", Emote: name, Trail: path }[itemType],
		itemImage: `https://media.example.test/${key}`,
		itemName: `${itemType}: Quokka ${picture.slice(0, 6)}`,
		itemPrice: PRICE,
		itemRarity: "Rare",
		itemType,
		result: "pending",
		steamId: cast.member.steamId,
		title: "Quokka",
		type: "Item",
		userId: cast.member.id,
	});
	await db.WorkshopDesignModel.create({
		kind: KIND[itemType],
		picture,
		soundName: itemType === "Badge" ? "" : name,
		workshopId: doc._id,
	});
	return {
		id: String(doc._id),
		key,
		paths: [path, path.replace(".vmt", ".vtf")],
		picture,
	};
}

const accept = async (id: string) => String((await settleByVote(id)).itemId);

const itemOf = (id: string) => db.StoreItemModel.findById(id).lean();

async function steps(id: string): Promise<WorkshopPublishView["steps"]> {
	const res = await call("GET", `/api/workshop/submissions/${id}/publish`, {
		user: cast.mod,
	});
	expect(res.status).toBe(200);
	return ((await res.json()) as WorkshopPublishView).steps;
}

const states = async (id: string) =>
	Object.fromEntries((await steps(id)).map((step) => [step.id, step.state]));

async function packPaths(): Promise<string[]> {
	const pack = await db.ContentPackModel.findOne({ key: "core" }).lean();
	return (pack?.files ?? []).map((file) => file.path);
}

beforeAll(async () => {
	cast = await setUpCast();
	await db.WorkshopPublishModel.init();
	setMediaBucket({
		publicUrl: (key) => `https://media.example.test/${key}`,
		storage: {
			delete: (key) => {
				pictures.delete(key);
				return Promise.resolve();
			},
			get: (key) => Promise.resolve(pictures.get(key) ?? null),
			put: () => Promise.resolve(),
		},
	});
	setPublishTargets({
		compress: (bytes) => Promise.resolve(bytes),
		encode,
		fastdl: () => memoryBucket(fastdl),
		launcher: () => memoryBucket(launcher),
		served: () => Promise.resolve(true),
	});
}, 120_000);

beforeEach(async () => {
	fastdl.clear();
	launcher.clear();
	await db.WorkshopPublishModel.deleteMany({});
	await publishPack({
		files: [
			{
				path: OLD,
				sha256: "a".repeat(64),
				size: 5,
				url: contentUrl(PACK_BASE, OLD, "a".repeat(64)),
			},
		],
		key: "core",
		name: "Core",
	});
});

afterAll(async () => {
	setMediaBucket(undefined);
	await tearDown();
});

describe("publishing an accepted picture (#1630)", () => {
	for (const itemType of ["Trail", "Emote"] as const) {
		test(`${itemType}: both files reach every place, then it is priced`, async () => {
			const { id, paths } = await drawn(itemType);
			const itemId = await accept(id);
			expect((await itemOf(itemId))?.price).toBe(0);
			await runJob();
			expect(await states(id)).toEqual(ALL_DONE);
			expect([...fastdl.keys()]).toEqual(paths.map((p) => `tf/${p}.bz2`));
			expect([...launcher.keys()]).toEqual(
				paths.map((p) => `content/core/${p}`)
			);
			expect(await packPaths()).toEqual(
				expect.arrayContaining([OLD, ...paths])
			);
			const listed = await db.GameContentFileModel.find({
				path: { $in: paths },
			}).lean();
			expect(listed.map((file) => file.type)).toEqual(["material", "material"]);
			expect(listed.every((file) => file.enabled && file.download)).toBe(true);
			expect((await itemOf(itemId))?.price).toBe(PRICE);
		});
	}

	test("a second run after a crash makes the same files", async () => {
		const { id } = await drawn("Trail");
		await accept(id);
		await runJob();
		const first = new Map(fastdl);
		await db.WorkshopPublishModel.updateMany(
			{},
			{ $set: { open: true, "steps.fastdl.state": "pending" } }
		);
		await runJob();
		expect(await states(id)).toEqual(ALL_DONE);
		expect(fastdl).toEqual(first);
	});

	test("Badge: has no file, so it is for sale at once", async () => {
		const { id } = await drawn("Badge");
		const itemId = await accept(id);
		expect((await itemOf(itemId))?.price).toBe(PRICE);
		await runJob();
		expect(fastdl.size + launcher.size).toBe(0);
	});

	test("staff removed the picture before the accept: nothing goes out", async () => {
		const { id, key } = await drawn("Emote");
		pictures.delete(key);
		await db.MediaUploadModel.updateOne(
			{ key },
			{ $set: { removedAt: new Date() } }
		);
		const itemId = await accept(id);
		await runJob();
		const check = (await steps(id)).find((step) => step.id === "check");
		expect(check?.state).toBe("failed");
		expect(check?.message).toContain("The picture is not there any more.");
		expect(fastdl.size).toBe(0);
		expect((await itemOf(itemId))?.price).toBe(0);
	});
});

describe("taking a picture out of the game again", () => {
	test("staff remove the picture: both files, lists and the sale go", async () => {
		const { id, paths, picture } = await drawn("Trail");
		const itemId = await accept(id);
		await runJob();
		expect(fastdl.size).toBe(2);
		await db.mongoose.connection.transaction((session) =>
			takeOutOfGame(session, picture)
		);
		await runJob();
		expect(fastdl.size).toBe(0);
		expect(launcher.size).toBe(0);
		expect(await packPaths()).toEqual([OLD]);
		expect(
			await db.GameContentFileModel.countDocuments({ path: { $in: paths } })
		).toBe(0);
		expect((await itemOf(itemId))?.retiredAt).toBeInstanceOf(Date);
	});
});
