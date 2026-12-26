// /api/market/live-trades over HTTP (#535): hidden while the flag is off, only
// the two players see a table, and a press sent twice runs once.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import type {
	LiveTrade,
	LiveTradeBeatAnswer,
	LiveTradeCreated,
	LiveTradeStatus,
} from "@hype/contracts/live-trades";
import { LiveTradeModel, mongoose, ProfileModel } from "@hype/db";

import { setFlag } from "../../services/core/flags";
import { errorCode } from "../../testing/test-client";
import { loadMarketRoutesSuite, ownerOf } from "./market-routes.fixtures";

const { call, makeUser } = await loadMarketRoutesSuite();

const PATH = "/live-trades";

const switchLiveTrades = (on: boolean) =>
	setFlag("liveTrades", on, new mongoose.Types.ObjectId());

beforeEach(async () => {
	await switchLiveTrades(true);
});

afterEach(async () => {
	await switchLiveTrades(false);
});

/** A player whose page is open and who takes offers from everybody. */
async function online() {
	const user = await makeUser({ credits: 1000 });
	await ProfileModel.updateOne(
		{ userId: ownerOf(user).userId },
		{
			$set: {
				lastSeenWebAt: new Date(),
				"settings.tradeOffersTitan": "everyone",
			},
		}
	);
	return user;
}

async function invited() {
	const [red, blu] = [await online(), await online()];
	const res = await call("POST", PATH, {
		body: { player: blu.id },
		user: red,
	});
	expect(res.status).toBe(201);
	const { id } = (await res.json()) as LiveTradeCreated;
	return { blu, id, red };
}

describe("live trades over HTTP", () => {
	test("while the flag is off every route answers 404", async () => {
		const { blu, id, red } = await invited();
		await switchLiveTrades(false);
		const answers = await Promise.all([
			call("GET", PATH, { user: red }),
			call("GET", `${PATH}/players`, { user: red }),
			call("GET", `${PATH}/inventory`, { user: red }),
			call("GET", `${PATH}/${id}`, { user: red }),
			call("POST", PATH, { body: { player: blu.id }, user: red }),
			call("POST", `${PATH}/${id}/actions`, {
				body: { type: "accept" },
				user: blu,
			}),
		]);
		expect(answers.map((res) => res.status)).toEqual(answers.map(() => 404));
		expect((await LiveTradeModel.findById(id).lean())?.open).toBe(true);
	});

	test("signed-out visitors get nothing", async () => {
		const { id } = await invited();
		const answers = await Promise.all([
			call("GET", PATH),
			call("GET", `${PATH}/${id}`),
			call("POST", PATH, { body: { player: "somebody" } }),
		]);
		expect(answers.map((res) => res.status)).toEqual([401, 401, 401]);
	});

	test("invite, accept, chat and report", async () => {
		const { blu, id, red } = await invited();
		const status = (await (
			await call("GET", PATH, { user: blu })
		).json()) as LiveTradeStatus;
		expect(status.invites.map((invite) => invite.id)).toEqual([id]);

		const accepted = await call("POST", `${PATH}/${id}/actions`, {
			body: { type: "accept" },
			user: blu,
		});
		expect(accepted.status).toBe(200);
		expect((await accepted.json()) as LiveTrade).toMatchObject({
			trade: { phase: "open" },
			you: "blu",
		});

		const said = await call("POST", `${PATH}/${id}/messages`, {
			body: { text: "hello" },
			user: red,
		});
		const table = (await said.json()) as LiveTrade;
		expect(table.messages.map((message) => message.text)).toEqual(["hello"]);

		const beat = await call("POST", `${PATH}/${id}/beat`, {
			body: { presence: "here" },
			user: blu,
		});
		expect((await beat.json()) as LiveTradeBeatAnswer).toMatchObject({
			rev: table.rev,
		});
	});

	test("somebody else can not see or touch the table", async () => {
		const { id } = await invited();
		const user = await online();
		const answers = await Promise.all([
			call("GET", `${PATH}/${id}`, { user }),
			call("POST", `${PATH}/${id}/actions`, {
				body: { type: "cancel" },
				user,
			}),
			call("POST", `${PATH}/${id}/messages`, { body: { text: "hi" }, user }),
			call("POST", `${PATH}/${id}/beat`, { body: { presence: "here" }, user }),
		]);
		expect(await Promise.all(answers.map(errorCode))).toEqual(
			answers.map(() => "NOT_FOUND")
		);
	});

	test("a chat line sent twice with one key is there once", async () => {
		const { blu, id, red } = await invited();
		await call("POST", `${PATH}/${id}/actions`, {
			body: { type: "accept" },
			user: blu,
		});
		const request = { body: { text: "once" }, key: randomUUID(), user: red };
		await call("POST", `${PATH}/${id}/messages`, request);
		await call("POST", `${PATH}/${id}/messages`, request);
		const row = await LiveTradeModel.findById(id).lean();
		expect(row?.messages).toHaveLength(1);
	});
});
