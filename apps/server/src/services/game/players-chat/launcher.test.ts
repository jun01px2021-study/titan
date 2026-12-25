// GET /players/:id/launcher (#45): a live launcher sign-in is a yes, a browser,
// an expired or a staff session is a no, and only the player's server may ask.
// With a launcher it names the outdated content packs of its last report (#1442),
// only those the map in the question uses.
import { beforeAll, beforeEach, expect, test } from "bun:test";

import {
	ContentPackModel,
	LauncherPacksModel,
	SessionModel,
	UserModel,
} from "@hype/db";
import type { PlayerLauncherResponse } from "@hype/game-contract";

import type { App } from "../../../app";
import { createSimServer } from "../testing/sim";
import { A, B, getJson, resetPlayersChat, setupPlayersChat } from "./testing";

const DAY_MS = 86_400_000;

let app: App;

beforeAll(async () => {
	app = await setupPlayersChat();
}, 120_000);

beforeEach(async () => {
	await resetPlayersChat();
});

async function signIn(
	token: string,
	userAgent: string,
	extra: { expiresAt?: Date; impersonatedBy?: string } = {}
): Promise<void> {
	await UserModel.updateOne(
		{ steamId: A },
		{ $setOnInsert: { email: `${A}@example.test`, name: "Alpha" } },
		{ upsert: true }
	);
	const user = await UserModel.findOne({ steamId: A }).lean();
	if (!user?._id) {
		throw new Error("the test user is missing");
	}
	await SessionModel.create({
		expiresAt: new Date(Date.now() + DAY_MS),
		token,
		userAgent,
		userId: user._id,
		...extra,
	});
}

test("only a live launcher sign-in counts as having the launcher", async () => {
	const sim = await createSimServer(app);
	sim.connect(A, "Alpha");
	await sim.heartbeat();
	await sim.flush();
	const read = async () => {
		const res = await getJson<PlayerLauncherResponse>(
			sim,
			`/players/${A}/launcher`
		);
		expect(res.status).toBe(200);
		return res.body.launcher;
	};

	expect(await read()).toBe(false);
	await signIn("browser", "Mozilla/5.0 (Windows NT 10.0; Win64; x64)");
	await signIn("expired", "TitanDesktop/1.0.0", {
		expiresAt: new Date(Date.now() - DAY_MS),
	});
	await signIn("staff", "TitanDesktop/1.0.0", { impersonatedBy: "staff" });
	expect(await read()).toBe(false);
	await signIn("launcher", "TitanDesktop/1.0.0");
	expect(await read()).toBe(true);
});

test("names the packs of the last report that titan.tf has a newer version of", async () => {
	const sim = await createSimServer(app);
	sim.connect(A, "Alpha");
	await sim.heartbeat();
	await sim.flush();
	await signIn("browser", "Mozilla/5.0 (Windows NT 10.0; Win64; x64)");
	const user = await UserModel.findOne({ steamId: A }).lean();
	if (!user) {
		throw new Error("the test user is missing");
	}
	const read = async () => {
		const res = await getJson<PlayerLauncherResponse>(
			sim,
			`/players/${A}/launcher`
		);
		expect(res.status).toBe(200);
		return res.body.outdatedPacks;
	};
	const report = (
		packs: { key: string; version: string }[],
		reportedAt = new Date()
	) =>
		LauncherPacksModel.updateOne(
			{ userId: user._id },
			{ $set: { packs, reportedAt } },
			{ upsert: true }
		);
	const pack = (key: string, name: string, hash: string, sort: number) => ({
		key,
		name,
		sort,
		treeHash: hash.repeat(64),
		version: `2026.12.20-${hash.repeat(8)}`,
	});
	await ContentPackModel.create([
		pack("maps", "Titan Maps", "a", 1),
		pack("sounds", "Titan Sounds", "b", 2),
		{ ...pack("hidden", "Hidden", "c", 3), published: false },
	]);
	const maps = { key: "maps", version: "2026.12.20-aaaaaaaa" };
	const oldMaps = { key: "maps", version: "2026.12.01-00000000" };
	const oldSounds = { key: "sounds", version: "2026.12.01-00000000" };

	// A report without a live launcher sign-in may be out of date itself.
	await report([oldMaps]);
	expect(await read()).toBeNull();
	await signIn("launcher", "TitanDesktop/1.0.0");
	expect(await read()).toEqual(["Titan Maps"]);

	await report([oldSounds, oldMaps]);
	expect(await read()).toEqual(["Titan Maps", "Titan Sounds"]);
	await report([maps]);
	expect(await read()).toEqual([]);
	// The same files under another date are current.
	await report([{ key: "maps", version: "2026.12.02-aaaaaaaa" }]);
	expect(await read()).toEqual([]);
	// Packs titan.tf does not offer can't be updated.
	await report([
		{ key: "hidden", version: "1" },
		{ key: "gone", version: "1" },
	]);
	expect(await read()).toEqual([]);

	// Nothing to compare: no pack turned on, a report from long ago, or none.
	await report([]);
	expect(await read()).toBeNull();
	await report([oldMaps], new Date(Date.now() - 31 * DAY_MS));
	expect(await read()).toBeNull();
	await LauncherPacksModel.deleteMany({});
	expect(await read()).toBeNull();
});

test("names the packs that are on and current, so the game has their files", async () => {
	const sim = await createSimServer(app);
	sim.connect(A, "Alpha");
	await sim.heartbeat();
	await sim.flush();
	const read = async () => {
		const res = await getJson<PlayerLauncherResponse>(
			sim,
			`/players/${A}/launcher?map=pl_upward`
		);
		expect(res.status).toBe(200);
		return res.body.currentPacks;
	};
	const report = async (
		packs: { key: string; version: string }[],
		reportedAt = new Date()
	) => {
		const user = await UserModel.findOne({ steamId: A }).lean();
		await LauncherPacksModel.updateOne(
			{ userId: user?._id },
			{ $set: { packs, reportedAt } },
			{ upsert: true }
		);
	};
	const pack = (key: string, hash: string, sort: number) => ({
		key,
		name: key,
		sort,
		treeHash: hash.repeat(64),
		version: `2026.12.25-${hash.repeat(8)}`,
	});
	await ContentPackModel.create([
		pack("core", "a", 1),
		pack("maps-koth", "b", 2),
	]);
	const core = { key: "core", version: "2026.12.25-aaaaaaaa" };
	const oldCore = { key: "core", version: "2026.12.24-00000000" };
	const maps = { key: "maps-koth", version: "2026.12.25-bbbbbbbb" };

	await signIn("browser", "Mozilla/5.0 (Windows NT 10.0; Win64; x64)");
	await report([core]);
	expect(await read()).toEqual([]);
	await signIn("launcher", "TitanDesktop/1.0.0");
	expect(await read()).toEqual(["core"]);
	// Whatever the map: maps-koth is not used on this one.
	await report([maps, oldCore]);
	expect(await read()).toEqual(["maps-koth"]);
	// The same files under another date.
	await report([{ key: "core", version: "2026.12.20-aaaaaaaa" }]);
	expect(await read()).toEqual(["core"]);
	// Core turned off, a pack that is not offered, or a report from long ago.
	await report([{ key: "gone", version: "1" }]);
	expect(await read()).toEqual([]);
	await report([core], new Date(Date.now() - 31 * DAY_MS));
	expect(await read()).toEqual([]);
});

test("names only the outdated packs that the server's map uses", async () => {
	const sim = await createSimServer(app);
	sim.connect(A, "Alpha");
	await sim.heartbeat();
	await sim.flush();
	await signIn("launcher", "TitanDesktop/1.0.0");
	const user = await UserModel.findOne({ steamId: A }).lean();
	if (!user) {
		throw new Error("the test user is missing");
	}
	const published = (
		key: string,
		name: string,
		sort: number,
		map?: string
	) => ({
		files: map
			? [
					{
						path: `maps/${map}.bsp`,
						sha256: "d".repeat(64),
						size: 1,
						url: `https://cdn.example.test/maps/${map}.bsp`,
					},
				]
			: [],
		key,
		name,
		sort,
		treeHash: "a".repeat(64),
		version: "2026.12.20-aaaaaaaa",
	});
	await ContentPackModel.create([
		published("core", "Titan Core", 1),
		published("mode-mvm", "Mann vs Machine", 2),
		published("maps-ma", "Machine Attacks Maps", 3, "mvm_ma_titan_rc1"),
		published("maps-koth", "KOTH Maps", 4, "koth_titan_v2"),
	]);
	const old = "2026.12.01-00000000";
	const report = (keys: string[]) =>
		LauncherPacksModel.updateOne(
			{ userId: user._id },
			{
				$set: {
					packs: keys.map((key) => ({ key, version: old })),
					reportedAt: new Date(),
				},
			},
			{ upsert: true }
		);
	const read = async (query: string) => {
		const res = await getJson<PlayerLauncherResponse>(
			sim,
			`/players/${A}/launcher${query}`
		);
		expect(res.status).toBe(200);
		return res.body.outdatedPacks;
	};

	await report(["mode-mvm", "maps-ma", "maps-koth"]);
	expect(await read("?map=pl_upward")).toEqual([]);
	expect(await read("?map=koth_titan_v2")).toEqual(["KOTH Maps"]);
	expect(await read("?map=mvm_decoy")).toEqual(["Mann vs Machine"]);
	expect(await read("?map=mvm_ma_titan_rc1")).toEqual([
		"Mann vs Machine",
		"Machine Attacks Maps",
	]);
	// A server that does not send its map hears of every outdated pack.
	expect(await read("")).toHaveLength(3);
	// The core pack is used on every map.
	await report(["core", "maps-koth"]);
	expect(await read("?map=pl_upward")).toEqual(["Titan Core"]);
	// The launcher reports the new version: nothing is outdated any more.
	await LauncherPacksModel.updateOne(
		{ userId: user._id },
		{ $set: { "packs.$[].version": "2026.12.20-aaaaaaaa" } }
	);
	expect(await read("?map=koth_titan_v2")).toEqual([]);
});

test("a server cannot ask about a player who is not on it", async () => {
	const sim = await createSimServer(app);
	const res = await getJson(sim, `/players/${B}/launcher`);
	expect(res.status).toBe(403);
});
