// server-admin: the `shadowBan` section (#261). In force on official servers
// until the end date or until staff lift it, on every server the player joins;
// any other server is told "no", and the reason never leaves the website.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import { ShadowBanModel } from "@hype/db";

import type { App } from "../../../app";
import { createSimServer } from "../testing/sim";
import { loadShadowBan } from "./shadow-ban";
import {
	heartbeat,
	PLAYER,
	resetServerAdmin,
	sectionOf,
	setupServerAdmin,
	userIdOf,
} from "./testing";

let app: App;

const NONE = { active: false, expiresAt: null };
const HOUR_MS = 3_600_000;
const REASON = "Spins and never misses a head";

beforeAll(async () => {
	app = await setupServerAdmin();
}, 120_000);

beforeEach(async () => {
	await resetServerAdmin();
});

/** A server with PLAYER on it, and what it is told about them. */
async function joined(name: string) {
	const sim = await createSimServer(app, { name });
	sim.connect(PLAYER, "Victim");
	await heartbeat(sim, 1);
	return () => sim.snapshot(PLAYER, { sections: ["shadowBan"] });
}

async function shadowBanned(expiresAt: Date) {
	const userId = await userIdOf(PLAYER);
	return await ShadowBanModel.create({
		createdAt: new Date(),
		expiresAt,
		issuedById: userId,
		reason: REASON,
		steamId: PLAYER,
		userId,
	});
}

const unix = (date: Date) => Math.floor(date.getTime() / 1000);

describe("shadowBan section", () => {
	test("in force on each server until it is lifted, without the reason", async () => {
		const pub = await joined("Titan.TF | Pub");
		expect(sectionOf(await pub(), "shadowBan")).toEqual(NONE);
		const expiresAt = new Date(Date.now() + HOUR_MS);
		const ban = await shadowBanned(expiresAt);
		const told = { active: true, expiresAt: unix(expiresAt) };
		const snap = await pub();
		expect(sectionOf(snap, "shadowBan")).toEqual(told);
		expect(JSON.stringify(snap.body)).not.toContain(REASON);
		const mvm = await joined("Titan.TF | MvM");
		expect(sectionOf(await mvm(), "shadowBan")).toEqual(told);
		await ShadowBanModel.updateOne(
			{ _id: ban._id },
			{ $set: { liftedAt: new Date() } }
		);
		expect(sectionOf(await pub(), "shadowBan")).toEqual(NONE);
	});

	test("over at the end date with nothing run", async () => {
		await joined("Titan.TF | Pub");
		const expiresAt = new Date(Date.now() + HOUR_MS);
		await shadowBanned(expiresAt);
		const at = (ms: number) =>
			loadShadowBan(PLAYER, new Date(ms), { trust: "official" });
		expect((await at(expiresAt.getTime() - 1000)).active).toBe(true);
		expect(await at(expiresAt.getTime())).toEqual(NONE);
	});

	test("a server that is not ours is always told no", async () => {
		await joined("Titan.TF | Pub");
		await shadowBanned(new Date(Date.now() + HOUR_MS));
		for (const trust of ["community", "dev"] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: two servers, in order
			expect(await loadShadowBan(PLAYER, new Date(), { trust })).toEqual(NONE);
		}
	});
});
