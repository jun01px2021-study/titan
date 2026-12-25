/// <reference types="bun" />

// "Interested" (#1922) as the server draws it: the count, who is named, the
// button, and Join on the panel and on the notification.
import { afterAll, describe, expect, test } from "bun:test";
import {
	INTERESTED_NEEDED,
	INTERESTED_NOTICE,
	type InterestedJoin,
	type InterestedState,
	type InterestedTarget,
	interestedKey,
} from "@hype/contracts/interested";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { ME_QUERY_KEY } from "@/lib/live/query-keys";

import { InterestedAnswer } from "./interested-answer";
import { InterestedPanel } from "./interested-panel";
import { useSetInterested, withInterest } from "./use-interested";

const TARGET: InterestedTarget = { kind: "mode", playlist: "mvm-x1000" };
const KEY = interestedKey(TARGET);
const CONNECT = "steam://connect/203.0.113.10:27015";
const STATE: InterestedState = {
	available: true,
	count: 0,
	hidden: 0,
	mine: false,
	people: [],
	target: KEY,
	title: "MvM x1000",
	until: null,
};
const READY: InterestedJoin = {
	connectUrl: CONNECT,
	server: "MvM x1000 #2",
	state: "ready",
	title: "MvM x1000",
};
const soon = () => new Date(Date.now() + 30 * 60_000).toISOString();

function html(
	node: ReactNode,
	{
		join = READY,
		query = "",
		signedIn = true,
		state = {},
	}: {
		join?: InterestedJoin;
		query?: string;
		signedIn?: boolean;
		state?: Partial<InterestedState>;
	} = {}
) {
	const client = new QueryClient();
	client.setQueryData(["servers", "interested", KEY], { ...STATE, ...state });
	client.setQueryData(["servers", "interested-join", KEY], join);
	client.setQueryData(
		ME_QUERY_KEY,
		signedIn ? { profile: { steamId: "76561198000000002" } } : null
	);
	return renderToStaticMarkup(
		<SearchParamsContext.Provider value={new URLSearchParams(query)}>
			<QueryClientProvider client={client}>{node}</QueryClientProvider>
		</SearchParamsContext.Provider>
	);
}
const panel = (options?: Parameters<typeof html>[1]) =>
	html(<InterestedPanel target={TARGET} />, options);

describe("the panel", () => {
	test("says how it works and has the button", () => {
		const page = panel();
		expect(page).toContain("Nobody is interested yet");
		expect(page).toContain(`At ${INTERESTED_NEEDED} players`);
		expect(page).toContain("Interested</button>");
		expect(page).not.toContain(CONNECT);
	});

	test("asks a signed-out player to sign in", () => {
		const page = panel({ signedIn: false });
		expect(page).toContain("Sign in to take part");
		expect(page).not.toContain("Interested</button>");
	});

	test("shows nothing where no server can run it", () => {
		expect(panel({ state: { available: false } })).toBe("");
	});

	test("switches off, and has Join once enough are interested", () => {
		const waiting = { count: 2, mine: true, until: soon() };
		const page = panel({ state: waiting });
		expect(page).toContain("Not interested any more");
		expect(page).not.toContain(CONNECT);
		const full = { ...waiting, count: INTERESTED_NEEDED };
		expect(panel({ state: full })).toContain(`href="${CONNECT}"`);
		// Who is not one of them presses Interested first.
		expect(panel({ state: { count: INTERESTED_NEEDED } })).not.toContain(
			CONNECT
		);
	});

	test("the notice's link has Join, also when the others are gone", () => {
		const query = `join=${encodeURIComponent(KEY)}`;
		expect(panel({ query })).toContain(`href="${CONNECT}"`);
		expect(panel({ query: "join=mode%3Aother" })).not.toContain(CONNECT);
	});
});

describe("the tap (#1533)", () => {
	const realFetch = globalThis.fetch;
	afterAll(() => {
		globalThis.fetch = realFetch;
	});

	test("counts the player in or out once", () => {
		const others = { ...STATE, count: 2 };
		const inNow = withInterest(others, true);
		expect(inNow).toMatchObject({ count: 3, mine: true });
		expect(withInterest(inNow, true)).toBe(inNow);
		expect(withInterest(inNow, false)).toEqual(others);
	});

	test("shows before the server answers and goes back when it refuses", async () => {
		const client = new QueryClient();
		const key = ["servers", "interested", KEY];
		const now = () => client.getQueryData<InterestedState>(key);
		client.setQueryData(key, STATE);
		const whileSaving: unknown[] = [];
		globalThis.fetch = (() => {
			whileSaving.push(now());
			return Promise.resolve(
				Response.json({ error: { code: "NO", message: "No" } }, { status: 409 })
			);
		}) as unknown as typeof fetch;
		const taps: ReturnType<typeof useSetInterested>[] = [];
		const Tap = () => {
			taps.push(useSetInterested(KEY));
			return null;
		};
		renderToStaticMarkup(
			<QueryClientProvider client={client}>
				<Tap />
			</QueryClientProvider>
		);
		const saving = taps[0]?.mutateAsync({ on: true, target: KEY });
		await expect(saving).rejects.toThrow("No");
		expect(whileSaving).toHaveLength(1);
		expect(whileSaving[0]).toMatchObject({ count: 1, mine: true });
		expect(now()).toEqual(STATE);
	});
});

describe("the notification", () => {
	const answer = (over: { createdAt?: string; type?: string } = {}) =>
		html(
			<InterestedAnswer
				notice={{
					createdAt: new Date().toISOString(),
					href: `/servers?join=${encodeURIComponent(KEY)}`,
					type: INTERESTED_NOTICE,
					...over,
				}}
				onAnswered={() => undefined}
			/>
		);

	test("joins the server where they meet", () => {
		expect(answer()).toContain(`href="${CONNECT}"`);
		expect(answer()).toContain("Join MvM x1000 #2");
	});

	test("is plain history later, and other notifications get no Join", () => {
		expect(answer({ createdAt: "2026-01-01T00:00:00.000Z" })).toBe("");
		expect(answer({ type: "lfg.invite" })).toBe("");
	});

	test("says to wait while the server gets ready", () => {
		const join = { ...READY, connectUrl: "", server: "" };
		const full = INTERESTED_NEEDED;
		const state = { count: full, mine: true, until: soon() };
		expect(panel({ join: { ...join, state: "starting" }, state })).toContain(
			"A server is getting ready"
		);
		expect(panel({ join: { ...join, state: "full" }, state })).toContain(
			"Every server is full"
		);
	});
});
