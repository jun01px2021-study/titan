// What account deletion and the export do with live trades (#535): an open table
// closes, the player's own chat lines go, the other player's stay, and an
// export names nobody else.
import { describe, expect, setDefaultTimeout, test } from "bun:test";

import { SERVER_TEST_DB_URL } from "../../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const { LiveTradeModel, mongoose } = await import("@hype/db");
const { actAtTable, sayAtTable } = await import("../../market/live-trades");
const { setupMarketDb } = await import("../../market/exchange-test-helpers");
const { invite, onlineUser, openTable } = await import(
	"../../market/live-trade-test-helpers"
);
const { eraseAccount } = await import("./delete");
const { accountPlans } = await import("./policy");
const { OTHER_PLAYER, redactDocument } = await import("./redact");

setDefaultTimeout(60_000);

setupMarketDb();

type Player = Awaited<ReturnType<typeof onlineUser>>;

const erase = (player: Player) =>
	eraseAccount({
		steamId: null,
		userId: new mongoose.Types.ObjectId(String(player.userId)),
	});

const tableOf = (id: string) => LiveTradeModel.findById(id).lean();

describe("a deleted account", () => {
	test("leaves its table, and only its own chat lines go", async () => {
		const red = await onlineUser("red");
		const blu = await onlineUser("blu");
		const old = await openTable(blu, red);
		await sayAtTable(red, old, "from red, at the old table");
		await actAtTable(blu, old, { type: "cancel" });
		const id = await openTable(red, blu);
		await sayAtTable(red, id, "from red");
		await sayAtTable(blu, id, "from blu");
		const tally = await erase(red);
		expect(tally.failed).toEqual([]);
		expect(tally.anonymised.live_trades).toBe(2);
		const row = await tableOf(id);
		expect(row).toMatchObject({ open: false, seatedIds: [] });
		expect(row?.messages.map((line) => line.text)).toEqual(["from blu"]);
		expect((await tableOf(old))?.messages).toHaveLength(0);
	});

	test("closes an invite it got as well", async () => {
		const red = await onlineUser("asks");
		const blu = await onlineUser("asked");
		const id = await invite(red, blu);
		expect((await erase(blu)).failed).toEqual([]);
		expect((await tableOf(id))?.open).toBe(false);
	});
});

describe("an export", () => {
	test("hides the other player's id wherever the table has it", async () => {
		const red = await onlineUser("exports");
		const blu = await onlineUser("partner");
		const row = await tableOf(await openTable(red, blu));
		const plan = accountPlans().find((p) => p.collection === "live_trades");
		const out = redactDocument(row as Record<string, unknown>, {
			steamId: null,
			userId: String(red.userId),
			userRefs: new Set(plan?.userRefs),
		});
		expect(out).toMatchObject({
			bluId: OTHER_PLAYER,
			redId: String(red.userId),
			seatedIds: [String(red.userId), OTHER_PLAYER],
		});
		expect(JSON.stringify(out)).not.toContain(String(blu.userId));
	});
});
