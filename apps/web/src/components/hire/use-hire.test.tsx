/// <reference types="bun" />
// What moves gems is sent once however often it is tapped, and no window
// waits for the page to load again (#1533).
import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import type { HireJobView, HireMine } from "@hype/contracts/hire";
import {
	QueryClient,
	QueryClientProvider,
	QueryObserver,
} from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

import { SAMPLE_HIRE_MINE } from "./sample-hire";
import { useAnswer, useAsk, withAnswer } from "./use-hire";

const MINE_KEY = ["hire", "mine"];
const player = { avatar: "", name: "Player", steamId: "76561198000000002" };
const ASK: HireJobView = {
	answerBy: "2026-01-01T00:02:00.000Z",
	askerSteamId: player.steamId,
	createdAt: "2026-01-01T00:00:00.000Z",
	endedAt: null,
	endedWhy: null,
	feeGems: 0,
	feePercent: 10,
	heldGems: 0,
	hirer: player,
	id: "a".repeat(24),
	minutes: 30,
	paidGems: 0,
	pricePerMinute: 20,
	refundedGems: 0,
	status: "asked",
	target: player,
	totalGems: 600,
	waitUntil: null,
	waitWhy: null,
	workedSeconds: 0,
};
const JOB: HireJobView = { ...ASK, heldGems: 600, status: "running" };
const ENDED = "2026-01-01T00:30:00.000Z";
const mine = (more: Partial<HireMine>): HireMine => ({
	...SAMPLE_HIRE_MINE,
	...more,
});

const realFetch = globalThis.fetch;
let sent: string[] = [];
let answer: HireJobView = ASK;

beforeEach(() => {
	sent = [];
	globalThis.fetch = ((path: string) => {
		sent.push(path);
		return Promise.resolve(Response.json({ job: answer }));
	}) as unknown as typeof fetch;
});

afterAll(() => {
	globalThis.fetch = realFetch;
});

/** What the hook gives a component on this page. */
function hook<T>(client: QueryClient, use: () => T): T {
	const got: T[] = [];
	const Reader = () => {
		got.push(use());
		return null;
	};
	renderToStaticMarkup(
		<QueryClientProvider client={client}>
			<Reader />
		</QueryClientProvider>
	);
	return got[0] as T;
}

describe("an answer that moves gems", () => {
	test("two quick taps send one request, and the question is gone", async () => {
		answer = JOB;
		const client = new QueryClient();
		client.setQueryData(MINE_KEY, mine({ asks: [ASK] }));
		const accept = hook(client, () => useAnswer(ASK.id));
		await Promise.all([
			accept.mutateAsync({ accept: true }),
			accept.mutateAsync({ accept: true }),
		]);
		expect(sent).toEqual([`/api/hire/jobs/${ASK.id}/answer`]);
		expect(client.getQueryData<HireMine>(MINE_KEY)).toEqual(mine({ job: JOB }));
	});
});

describe("the ask window", () => {
	test("may close while the page is still loading again", async () => {
		answer = ASK;
		const client = new QueryClient();
		client.setQueryData(MINE_KEY, mine({}));
		let reloads = 0;
		const page = new QueryObserver<HireMine>(client, {
			queryFn: () => {
				reloads += 1;
				return new Promise<HireMine>(() => undefined);
			},
			queryKey: MINE_KEY,
			staleTime: Number.POSITIVE_INFINITY,
		});
		const leave = page.subscribe(() => undefined);
		// It closes when this ends; the reload never does.
		await hook(client, () => useAsk(() => undefined)).mutateAsync({
			feePercent: 10,
			minutes: 30,
			offerId: "b".repeat(24),
			pricePerMinute: 20,
		});
		expect(reloads).toBe(1);
		expect(client.getQueryData<HireMine>(MINE_KEY)?.asks).toEqual([ASK]);
		leave();
	});
});

describe("the server's answer on my side of the page", () => {
	test("a finished job goes to the history, a declined question just goes", () => {
		const done: HireJobView = { ...JOB, endedAt: ENDED, status: "done" };
		expect(withAnswer(mine({ job: JOB }), { job: done })).toEqual(
			mine({ history: [done] })
		);
		const declined: HireJobView = {
			...ASK,
			endedAt: ENDED,
			status: "declined",
		};
		expect(withAnswer(mine({ asks: [ASK] }), { job: declined })).toEqual(
			mine({})
		);
	});

	test("an offer that was taken down is gone", () => {
		expect(withAnswer(mine({}), { offer: null }).offer).toBeNull();
	});
});
